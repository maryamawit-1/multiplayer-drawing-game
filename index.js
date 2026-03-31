const express = require('express');
const app = express();
const wordData = require('./words.json')
const allWords = wordData.words
app.use(express.static('public'))

const expressServer = app.listen(8080, ()=>{
    console.log("Server running on port 8080")
})

const socketio = require('socket.io')
const io= socketio(expressServer)
const rooms={};
const minPoints = 50
const maxPoints = 350

function pickRandomWord(words){
    const result =[]
    const copy = words.slice()

    for(let i=0; i< 3; i++){
        const r = Math.floor(Math.random() * copy.length)
        result.push(copy[r])
        copy.splice(r, 1)
    }

    return result
}

function getCurrentDrawer(room){
    const roomData = rooms[room]
    if(!roomData || roomData.players.length === 0) return null
    return roomData.players[roomData.drawerIndex]
}

function startNextRound(roomId, forceDrawerIndex = null){
    const room = rooms[roomId]

    if(forceDrawerIndex !== null){
        room.drawerIndex = forceDrawerIndex % room.players.length
    }else{
        room.drawerIndex= (room.drawerIndex +1) % room.players.length
    }
    
    room.word = null;
    room.correctGuessers = new Set()

    const drawer = room.players[room.drawerIndex]

    io.to(drawer.id).emit('chooseWord', pickRandomWord(allWords))
    io.to(roomId).emit('clearCanvas')
    //io.to(roomId).emit('waitingForDrawer')
}

function startFirstRound(roomId){
    const room = rooms[roomId]
    room.drawerIndex = 0
    room.word = null
    room.correctGuessers = new Set()
    const drawer = room.players[room.drawerIndex]

    io.to(drawer.id).emit('chooseWord', pickRandomWord(allWords))

    //io.to(roomId).emit('waitingForDrawer')

}
function endRoundEarly(roomId){

    const room = rooms[roomId]
    if(!room) return

    if(room.interval){
        clearInterval(room.interval);
        room.interval = null;
    }
    if(room.timer){
        clearTimeout(room.timer);
        room.timer = null;
    }

    io.to(roomId).emit('chat message', `All guessers guessed! Round ended early.`);
    io.to(roomId).emit('roundEnded', room.word)
    io.to(roomId).emit('roundScores', room.players);

    room.word= null
    room.correctGuessers = new Set()
    room.round ++

    startNextRound(roomId)
}
function startRoundTimer(roomId){
    const room = rooms[roomId]
    if(!room) return;

    
    io.to(roomId).emit("timerUpdate", room.timeLeft)
    if(room.interval){
        clearInterval(room.interval)
        room.interval = null}
    if(room.timer) {
        clearTimeout(room.timer)
        room.timer = null
    }

    room.timeLeft = 9
    io.to(roomId).emit("timerUpdate", room.timeLeft)

    room.interval = setInterval(() => {
        room.timeLeft--;
        io.to(roomId).emit("timerUpdate", room.timeLeft);

        if (room.timeLeft <= 0) {
            clearInterval(room.interval);
            room.interval= null};
    }, 1000);

    room.timer = setTimeout(()=>{
        if(room.interval){
            clearInterval(room.interval);
            room.interval = null;
        }
        io.to(roomId).emit('chat message', 'Round ended!')
        io.to(roomId).emit('roundEnded', room.word)
        room.word = null
        
        io.to(roomId).emit("roundScores", room.players);
        startNextRound(roomId)
        room.round ++ 
    }, 9 *1000)
}
io.on('connection', socket=>{

    console.log('a user connected')

    socket.on('join', ({username, room})=>{
        socket.join(room)
        const newPlayer={
            id: socket.id,
            username: username,
            score: 0,
            isDrawing: false,
            gussed: false
        }

        if(!rooms[room]){
            rooms[room]= {
                players: [],
                drawerIndex: 0,
                word: null,
                round: 1,
                timer: null,
                interval: null,
                state: "waiting"
            }
        }

        rooms[room].players.push(newPlayer)

        if(rooms[room].word){
            const drawer = rooms[room].players[rooms[room].drawerIndex]
            socket.emit("roundStarted", {
                drawer: drawer.username,
                wordLength: rooms[room].word.length,
                round: rooms[room].round,
                isDrawer: false})
        }
        if(rooms[room].players.length ===2 && !rooms[room].word){
            startFirstRound(room)
        }
        console.log(`Socket ${username} joined room: ${room}`)
        socket.to(room).emit('chat message', `System:${username} joined!`)
        
    })


    socket.on('chat message', (msg, username, room) => {
        const currentRoom = rooms[room];
        if (!currentRoom || !currentRoom.word) {
            socket.to(room).emit('chat message', `${username}: ${msg}`);
            return;
        }
        
        const guess = msg.trim().toLowerCase();
        const word = currentRoom.word.toLowerCase();

        const drawer = currentRoom.players[currentRoom.drawerIndex];

        if (socket.id === drawer.id) return;

        if (guess === word) {
            const guesser = currentRoom.players.find(p=>p.id === socket.id)

            currentRoom.correctGuessers.add(socket.id)
            let score = minPoints + (maxPoints - minPoints) * ( currentRoom.timeLeft/9)
            score = Math.floor(score)
            
            guesser.score += score
            
            //console.log(`${guesser.username}, ${guesser.score}`)
            io.to(room).emit("updatePlayerList", currentRoom.players);
            socket.to(room).emit('chat message', `${username} guessed the word!`);
            socket.emit('correctGuess');

            const totalGuesseres = currentRoom.players.length - 1
            if(currentRoom.correctGuessers.size === totalGuesseres){
                endRoundEarly(room)
            }
            return; 
        }

        socket.to(room).emit('chat message', `${username}: ${msg}`);
});
     
   socket.on('draw', (data, room)=>{
    const roomData = rooms[room]
    if (!roomData) return;
    const currentDrawer = roomData.players[roomData.drawerIndex]

    if (!currentDrawer) return;
    if(socket.id!== currentDrawer.id){
        return
    }
    
    io.to(room).emit('ondraw', {x: data.x, y: data.y, lineWidth: data.lineWidth, strokeStyle: data.strokeStyle})
   })

   socket.on('down',(data, room) =>{
    io.to(room).emit('ondown', {x: data.x, y: data.y})
   })

   socket.on('wordChosen', (word, roomId)=>{
        const room = rooms[roomId]
        if(!room) return

        const currentDrawer = room.players[room.drawerIndex]
        if(socket.id !== currentDrawer.id) return

        room.word = word
        room.correctGuessers = new Set()
        socket.to(roomId).emit('roundStarted', {
            drawer: currentDrawer.username,
            wordLength:word.length,
            round: rooms[roomId].round,
            isDrawer: false
        })

        socket.emit("roundStarted", {
            drawer: currentDrawer.username,
            wordLength: word.length,
            round: rooms[roomId].round,
            isDrawer: true  
        });

        startRoundTimer(roomId)

   
   })

   socket.on('clear', (roomId)=>{
    const room = rooms[roomId]

    if(!room) return
    const currentDrawer = room.players[room.drawerIndex]
    if(!currentDrawer)  return 

    if(socket.id !== currentDrawer.id) return
    io.to(roomId).emit('clearCanvas')
   })

   socket.on('disconnecting', ()=>{
        for(const roomId of socket.rooms){
            const room= rooms[roomId]
            if(!room) continue

            const index = room.players.findIndex(p=>p.id === socket.id)
            if(index === -1)  continue;
            const leavingPlayer = room.players[index]

            const isDrawer = index === room.drawerIndex

            if(leavingPlayer){
                io.to(roomId).emit("chat message", `System: ${leavingPlayer.username} left the game.`)
            }

            room.players.splice(index, 1)
            io.to(roomId).emit("updatePlayerList", room.players)
            
            if (room.players.length === 0) {delete rooms[room]; continue}

            if(index < room.drawerIndex){
                room.drawerIndex--
            }

            room.drawerIndex = room.drawerIndex % room.players.length

            if(room.interval){
                clearInterval(room.interval);
                room.interval = null;
                }
            if(room.timer){
                clearTimeout(room.timer);
                room.timer = null;
            }

            room.word= null
            room.correctGuessers = new Set()
            io.to(roomId).emit('roundEnded', room.word)

            if(isDrawer){
                io.to(roomId).emit("chat message", "System: The drawer disconnected - choosing a new drawer...")

                startNextRound(roomId, room.drawerIndex)
            }
            
        }
   })
})
