const socket= io()

const joinContainer = document.getElementById('join-container')
const gameContainer = document.getElementById('game-container')
const usernameInput= document.getElementById('username-input')
const chatForm = document.getElementById('chat-form')
const chatInput = document.getElementById('chat-input')
const roomInput = document.getElementById('room-input')
const messageDiv = document.getElementById('texts')
const roomDisplay= document.getElementById('current-room-display')
const canvas = document.getElementById('drawing-board')
const toolbar = document.getElementById('toolbar')
const playerListDiv = document.getElementById('player-list')
const ctx = canvas.getContext('2d')
const wordPicker = document.getElementById('word-picker')
const wordOptions = document.getElementById('word-options')
const timerDisplay = document.getElementById('round-timer')

let canvasOffsetX = 0 
let canvasOffsetY = 0


canvas.width= 1000
canvas.height = 800

canvas.style.width= "100%"
canvas.style.height = "100%"
let isPainting = false
let lineWidth = 5;

let startX;
let startY;

let isDrawer = false

let currentRoom =""

let timerInterval = null;

function resizeCanvas() {
    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width
    canvas.height = rect.height
}
document.getElementById('join-btn').addEventListener('click', ()=>{
    const room = roomInput.value
    const username= usernameInput.value
    if(room && username){
        currentRoom = room
        socket.emit('join', ({username, room}))

        joinContainer.style.display = 'none';
        gameContainer.style.display ='block';
        setTimeout(()=>{
            updateCanvasOffsets()
            resizeCanvas()
        }, 50)
        roomDisplay.innerText = `Room: ${room}  | User: ${username}`
    }
})

chatForm.addEventListener('submit', (e)=>{
    e.preventDefault()
    if(chatInput.value && currentRoom){
        socket.emit('chat message', chatInput.value, usernameInput.value, currentRoom)
        addMessage(`you: ${chatInput.value}`)

        chatInput.value= ''
    }
})

// socket.on('updatePlayerList', (players)=>{
//     renderPlayers(players)
// })

// function renderPlayers(players){
//     playerListDiv.innerHTML =""

//     players.forEach(player =>{
//         const playerElement = document.createElement('div')
//         playerElement.classList.add('player-entry')

//         playerElement.innerHTML =`
//         <span>${player.username}</span>
//         <span>Score: ${player.score}</span>`

        
//         if(player.id === socket.id){
//             playerElement.style.fontWeight = "bold"
//             playerElement.innerHTML += " (You)"
//         }

//         playerListDiv.appendChild(playerElement)
//     })
// }
socket.on('ondraw', ({x, y, lineWidth, strokeStyle})=>{
    ctx.lineWidth = lineWidth
    ctx.strokeStyle = strokeStyle
    ctx.lineTo(x * canvas.width, y* canvas.height)
    ctx.stroke()
})

socket.on('ondown', ({x, y})=>{
    ctx.beginPath()  
    ctx.moveTo(x * canvas.width, y * canvas.height)
})

socket.on('updatePlayerList', (players) => {
    playerListDiv.innerHTML = "";
    players.forEach(player => {
        const playerElement = document.createElement('div');
        playerElement.classList.add('player-entry');

        playerElement.innerHTML = `
            <span>${player.username}</span>
            <span>Score: ${player.score}</span>
        `;

        if (player.id === socket.id) {
            playerElement.style.fontWeight = "bold";
            playerElement.innerHTML += " (You)";
        }

        playerListDiv.appendChild(playerElement);
    });
});
 const throttledEmit= throttle(handleEmit, 10)
const draw = (e)=>{
   if (!isDrawer || !isPainting) return;

    const rect = canvas.getBoundingClientRect()

    const mouseX = e.clientX - rect.left
    const mouseY = e.clientY - rect.top

    const normX = mouseX / rect.width
    const normY = mouseY / rect.height

    const localX = normX * canvas.width
    const localY = normY * canvas.height

    ctx.lineWidth = lineWidth
    ctx.lineCap = 'round'
    ctx.lineJoint = 'round'
    ctx.lineTo (localX, localY)
    ctx.stroke()

    throttledEmit(normX, normY, lineWidth)
    
}

function handleEmit(x, y, lwidth){
    socket.emit('draw', { x,y, lineWidth: lwidth, strokeStyle: ctx.strokeStyle},  currentRoom)
}

function throttle(func, limit){
    let waiting = false;

    return function(...args){

        if(!waiting){
            func(...args)
            waiting = true

            setTimeout(()=>{
                waiting=false
            }, limit)
        }
    }

}


function updateCanvasOffsets(){
    const rect = canvas.getBoundingClientRect()
    canvasOffsetX = rect.left
    canvasOffsetY = rect.top
}

toolbar.addEventListener('click', e=>{
    if(e.target.id === 'clear'){
        if(!isDrawer) return 

        ctx.clearRect(0, 0, canvas.width, canvas.height)
        socket.emit('clear', currentRoom)
    }

    
})

socket.on('clearCanvas', ()=>{
    ctx.clearRect(0, 0, canvas.width, canvas.height)
})

toolbar.addEventListener('change', e=>{
    if(e.target.id === 'stroke'){
        ctx.strokeStyle = e.target.value
    }
    if(e.target.id === 'lineWidth'){
        lineWidth = e.target.value
    }
})

canvas.addEventListener('mousedown', e=>{
     if (!isDrawer) return;
    isPainting = true
    const rect = canvas.getBoundingClientRect()
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;

    ctx.beginPath()
    ctx.moveTo(normX * canvas.width, normY * canvas.height)
    socket.emit('down', {x: normX, y: normY}, currentRoom)
})

canvas.addEventListener('mouseup', e=>{
    isPainting = false
    ctx.stroke()
    ctx.beginPath()
})

canvas.addEventListener('mousemove', draw)

socket.on('chat message', msg => {
   
    if (msg.includes('guessed the word!')) {
        addMessage(msg, { color: 'green', fontSize: '16px', fontWeight: 'bold' });
    } else {
        addMessage(msg); 
    }
});


function addMessage(text, style = {}) {
    const p = document.createElement('p');
    p.textContent = text;

    if (style.color) p.style.color = style.color;
    if (style.fontSize) p.style.fontSize = style.fontSize;
    if (style.fontWeight) p.style.fontWeight = style.fontWeight;

    messageDiv.appendChild(p);
    messageDiv.scrollTop = messageDiv.scrollHeight;
}


socket.on('chooseWord', (words)=>{
    wordOptions.innerHTML =''
    words.forEach(word =>{
        const btn = document.createElement('button')
        btn.textContent = word
        btn.style.margin= "5px"
        btn.addEventListener('click', ()=>{
            socket.emit('wordChosen', word, currentRoom)
            wordPicker.style.display = 'none'
        })
        wordOptions.appendChild(btn);

    })
    wordPicker.style.display = 'block';
})

socket.on('roundStarted', ({drawer, wordLength, round, isDrawer: drawerFlag}) => {
    isDrawer = drawerFlag
    updateChatInput()
    addMessage(`Round ${round} started! ${drawer} is drawing`);
    
    document.getElementById('clear').disabled = !isDrawer;
    document.getElementById('stroke').disabled = !isDrawer;
    document.getElementById('lineWidth').disabled = !isDrawer;

    let display = "_ ".repeat(wordLength);
    canvas.style.pointerEvents = isDrawer ? "auto": "none"
    addMessage(`word: ${display}`);
});

socket.on('roundEnded', (word)=>{
    isDrawer = false;
    canvas.style.pointerEvents = 'none'
    timerDisplay.textContent = "Timer: ---"
    addMessage(`the word was ${word}`)
})

socket.on("timerUpdate", (secondsLeft)=>{
    
    timerDisplay.textContent = `Timer: ${secondsLeft}s`
})

socket.on('correctGuess', ()=>{
        addMessage(`you: guessed correctly!`, { color: 'green', fontSize: '16px', fontWeight: 'bold' })
})


function updateChatInput() {
    if(isDrawer){
        chatInput.disabled = true
        chatInput.placeholder = "You are drawing! Cannot guess."
    }else{
        chatInput.disabled = false
        chatInput.placeholder = "Type your guess here..."
    }
}

socket.on("roundScores", (players) => {
    const popup = document.getElementById("score-popup");
    const details = document.getElementById("score-details");

    details.innerHTML = "";

    players
        .sort((a, b) => b.score - a.score)
        .forEach(p => {
            const row = document.createElement("p");
            row.innerHTML = `<strong>${p.username}</strong>: ${p.score} pts`;
            details.appendChild(row);
        });

    popup.style.display = "block";
});

document.getElementById("close-score-popup").addEventListener("click", () => {
    document.getElementById("score-popup").style.display = "none";
});