import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';

const $ = id => document.getElementById(id);
const PLAYER = 'Vipilucho';
const STORAGE_KEY = 'mirror-chess-pgn-v2';
const GLYPHS = { w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'}, b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'} };
const VALUES = {p:100,n:320,b:335,r:500,q:900,k:0};
let game = new Chess(), model = new Map(), userColor = 'w';
let styleProfile = null, profileContext = new Map(), importedGames = 0, importedLive = 0;
let selected = null, targets = [], baseSeconds = 600, increment = 0;
let clocks = {w:600000,b:600000}, started = false, ended = false, aiThinking = false;
let flipped = false, sound = true, timer = null, lastTick = 0, audioCtx = null;
let pendingPromotion = null, generation = 0, activeGeneration = 0;

const positionKey = fen => fen.split(' ').slice(0,4).join(' ');
const formatTime = ms => { const safe=Math.max(0,ms); const s=Math.ceil(safe/1000); if(safe<10000)return '00:'+String(Math.floor(safe/1000)).padStart(2,'0')+'.'+Math.floor((safe%1000)/100); return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); };
const escapeHtml = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function showStatus(message, kind='') {
  $('game-status').textContent = message;
  $('game-status').dataset.kind = kind;
}
function beep(freq=520) {
  if (!sound) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const osc=audioCtx.createOscillator(), gain=audioCtx.createGain();
    osc.type='sine'; osc.frequency.value=freq; gain.gain.setValueAtTime(.035,audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.11);
    osc.connect(gain); gain.connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime+.12);
  } catch {}
}
function setActiveClocks() {
  // The upper strip always belongs to the AI; the lower strip always belongs to the human.
  const human=$('white-clock'), opponent=$('black-clock');
  const opponentColor=userColor==='w'?'b':'w';
  human.textContent=formatTime(clocks[userColor]);
  opponent.textContent=formatTime(clocks[opponentColor]);
  human.classList.toggle('active-clock',game.turn()===userColor && started && !ended);
  opponent.classList.toggle('active-clock',game.turn()===opponentColor && started && !ended);
  human.classList.toggle('low-time',clocks[userColor]<=10000);
  opponent.classList.toggle('low-time',clocks[opponentColor]<=10000);
}
function renderBoard() {
  const board=$('board'); board.replaceChildren();
  const files='abcdefgh', ranks=flipped?[1,2,3,4,5,6,7,8]:[8,7,6,5,4,3,2,1];
  const orderedFiles=flipped?[...files].reverse():[...files];
  const lastMove=game.history({verbose:true}).at(-1);
  for (const rank of ranks) for (const file of orderedFiles) {
    const square=file+rank, piece=game.get(square), cell=document.createElement('button');
    cell.type='button'; cell.className='square '+((files.indexOf(file)+rank)%2?'dark':'light');
    cell.dataset.square=square; cell.setAttribute('role','gridcell'); cell.setAttribute('aria-label',square+(piece?' '+piece.color+' '+piece.type:''));
    if(selected===square) cell.classList.add('selected');
    if(targets.includes(square)) cell.classList.add(piece?'legal-capture':'legal-target');
    if(lastMove && (lastMove.from===square || lastMove.to===square)) cell.classList.add('last-move');
    if(lastMove && lastMove.to===square) {
      cell.classList.add('move-arrival');
      const fromFile=orderedFiles.indexOf(lastMove.from[0]), toFile=orderedFiles.indexOf(lastMove.to[0]);
      const fromRank=ranks.indexOf(Number(lastMove.from[1])), toRank=ranks.indexOf(Number(lastMove.to[1]));
      cell.style.setProperty('--move-x',((fromFile-toFile)*114)+'%');
      cell.style.setProperty('--move-y',((fromRank-toRank)*114)+'%');
    }
    if(piece) {
      const img=document.createElement('img'); img.className='chess-piece'; img.alt=piece.color+' '+piece.type;
      const letter={k:'K',q:'Q',r:'R',b:'B',n:'N',p:'P'}[piece.type];
      img.src='https://lichess1.org/assets/piece/cburnett/'+piece.color+letter+'.svg';
      img.onerror=()=>{ const fallback=document.createElement('span'); fallback.className='piece-fallback '+(piece.color==='w'?'white':'black'); fallback.textContent=GLYPHS[piece.color][piece.type]; img.replaceWith(fallback); };
      cell.append(img);
    }
    cell.addEventListener('click',()=>onSquareClick(square));
    board.append(cell);
  }
  $('ranks').innerHTML=ranks.map(n=>'<span>'+n+'</span>').join('');
  $('bottom-files').innerHTML=orderedFiles.map(f=>'<span>'+f+'</span>').join('');
  renderMoves(); setActiveClocks();
  document.querySelector('.opponent-strip')?.classList.toggle('thinking',aiThinking&&!ended);
  $('your-side-label').textContent=(userColor==='w'?'WHITE':'BLACK')+' · '+(ended?'GAME FINISHED':aiThinking?'AI THINKING':game.turn()===userColor?'YOUR TURN':'AI TO MOVE');
}
function renderMoves() {
  const history=game.history();
  const list=$('move-list'); list.replaceChildren();
  if(!history.length) {
    const empty=document.createElement('div'); empty.className='empty-moves';
    empty.innerHTML='<span>♙</span><p>Your game will appear here.</p><small>Make the first move to begin.</small>'; list.append(empty);
  } else {
    for(let i=0;i<history.length;i+=2) {
      const row=document.createElement('div'); row.className='move-row';
      const no=document.createElement('span'); no.className='move-number'; no.textContent=(i/2+1)+'.';
      const white=document.createElement('span'); white.textContent=history[i]||'';
      const black=document.createElement('span'); black.textContent=history[i+1]||'';
      if(i===history.length-1) (i%2===0?white:black).classList.add('latest-move');
      row.append(no,white,black); list.append(row);
    }
  }
  $('move-count').textContent=history.length+' PLY';
  $('opening-label').textContent=history.length?history.slice(0,2).join(' '):'Starting position';
}
function render() { renderBoard(); }
function onSquareClick(square) {
  if(!started || ended || aiThinking || game.turn()!==userColor) return;
  const piece=game.get(square);
  if(selected) {
    const options=game.moves({square:selected,verbose:true}).filter(m=>m.to===square);
    if(options.length) {
      if(options.length>1) { openPromotion(options); return; }
      makeMove(options[0],true); return;
    }
  }
  selected=piece && piece.color===userColor ? square : null;
  targets=selected?game.moves({square:selected,verbose:true}).map(m=>m.to):[];
  render();
}
function openPromotion(options) {
  pendingPromotion=options; $('promotion-options').replaceChildren();
  for(const move of options) {
    const b=document.createElement('button'); b.type='button'; b.className='promotion-choice';
    b.textContent=GLYPHS[game.turn()][move.promotion]; b.title=move.promotion;
    b.onclick=()=>{ const chosen=move; $('promotion-modal').hidden=true; pendingPromotion=null; makeMove(chosen,true); };
    $('promotion-options').append(b);
  }
  $('promotion-modal').hidden=false;
}
function makeMove(move, byHuman) {
  if(ended||!syncClock()) return;
  const movingSide=game.turn();
  clockHistory.push({...clocks});
  try { game.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})}); }
  catch { clockHistory.pop(); showStatus('That move is not legal.'); return; }
  clocks[movingSide]+=increment*1000;
  selected=null; targets=[]; pendingPromotion=null; $('promotion-modal').hidden=true;
  beep();
  if(game.isGameOver()) {
    ended=true; aiThinking=false; stopClock(); clearTimeout(window.mirrorAiTimeout);
    showStatus(game.isCheckmate()?(byHuman?'Checkmate. You win!':'Checkmate. Your AI wins.'):'Game drawn.');
    render(); return;
  }
  render();
  if(game.turn()!==userColor) requestAiMove();
  else showStatus(game.isCheck()?'Your turn. Check!':'Your turn.');
}
let aiWorker=null, activeAiRequest=0, clockHistory=[];
function getAiWorker(){
  if(aiWorker)return aiWorker;
  aiWorker=new Worker('./ai-worker.js?v=2',{type:'module'});
  aiWorker.onmessage=e=>{
    const data=e.data||{};
    if(data.id!==activeAiRequest)return;
    clearTimeout(window.mirrorAiWatchdog);
    const ticket=activeGeneration;
    if(ticket!==generation||ended||!started||game.turn()===userColor){aiThinking=false;return;}
    if(data.error)console.warn('Mirror Chess worker:',data.error);
    const move=data.move?game.moves({verbose:true}).find(m=>m.from===data.move.from&&m.to===data.move.to&&(m.promotion||null)===(data.move.promotion||null)):null;
    const chosen=move||game.moves({verbose:true})[0]||null;
    if(!chosen){aiThinking=false;finishIfNoMoves();return;}
    const remaining=clocks[game.turn()];
    const delay=Math.max(35,Math.min(700,remaining*.06,(data.elapsed||0)*.16+100+Math.random()*180));
    window.mirrorAiTimeout=setTimeout(()=>{
      if(ticket!==generation||ended||!started||game.turn()===userColor){aiThinking=false;return;}
      aiThinking=false;makeMove(chosen,false);
    },delay);
  };
  aiWorker.onerror=error=>{
    console.error('Mirror Chess worker failed:',error);aiWorker=null;
    if(activeGeneration===generation&&aiThinking&&started&&!ended&&game.turn()!==userColor){
      aiThinking=false;const legal=game.moves({verbose:true});if(legal.length)makeMove(legal[0],false);
    }
  };
  return aiWorker;
}
function requestAiMove(){
  if(ended||!started||game.turn()===userColor||aiThinking)return;
  aiThinking=true;showStatus('Your chess double is thinking…');render();
  const ticket=++generation,id=++activeAiRequest;activeGeneration=ticket;
  clearTimeout(window.mirrorAiWatchdog);
  window.mirrorAiWatchdog=setTimeout(()=>{
    if(ticket!==generation||!aiThinking||ended||!started)return;
    console.warn('Mirror Chess AI watchdog: worker did not answer in time.');
    aiThinking=false;const legal=game.moves({verbose:true});
    if(legal.length)makeMove(legal[0],false);else finishIfNoMoves();
  },4200);
  const personal=model.get(positionKey(game.fen()))||[];
  const profile={whiteOpenings:styleProfile?.whiteOpenings||[],blackResponses:styleProfile?.blackResponses||{},context:styleProfile?.context||[]};
  try{
    getAiWorker().postMessage({id,fen:game.fen(),history:game.history(),profile,personalMoves:personal.map(m=>m.from+m.to+(m.promotion||'')),budget:Math.max(35,Math.min(2600,clocks[game.turn()]*.16,clocks[game.turn()]-150))});
  }catch(error){
    console.error('Could not start Mirror Chess worker:',error);aiThinking=false;
    const legal=game.moves({verbose:true});
    if(legal.length)window.mirrorAiTimeout=setTimeout(()=>{if(ticket===generation&&!ended)makeMove(legal[0],false);},350);
  }
}
function finishIfNoMoves(){
  if(game.isGameOver()){ended=true;aiThinking=false;stopClock();showStatus(game.isCheckmate()?'Checkmate.':'Draw.');render();}
}
function stopClock(){if(timer){clearInterval(timer);timer=null;}}
function syncClock(){
  if(!started||ended||!timer)return !ended;
  const now=performance.now();
  const elapsed=Math.max(0,now-lastTick);
  lastTick=now;
  const side=game.turn();
  clocks[side]=Math.max(0,clocks[side]-elapsed);
  if(clocks[side]<=0){
    clocks[side]=0;ended=true;aiThinking=false;generation++;clearTimeout(window.mirrorAiTimeout);stopClock();
    const opponent=side==='w'?'b':'w';
    const canMate=!game.isInsufficientMaterial();
    showStatus(canMate?(opponent==='w'?'White':'Black')+' wins on time.':'Draw. The opponent has insufficient mating material.');
    beep(180);render();return false;
  }
  if(clocks[side]<=10000&&!window['warned_'+side]){window['warned_'+side]=true;beep(760);}
  setActiveClocks();return true;
}
function startClock(){stopClock();lastTick=performance.now();timer=setInterval(syncClock,50);}
function startGame() {
  generation++; clearTimeout(window.mirrorAiTimeout);clearTimeout(window.mirrorAiWatchdog); aiThinking=false;
  game=new Chess(); started=true; ended=false; selected=null; targets=[]; pendingPromotion=null; clockHistory=[];
  $('promotion-modal').hidden=true; clocks={w:baseSeconds*1000,b:baseSeconds*1000};
  window.warned_w=false; window.warned_b=false; flipped=userColor==='b';
  render(); showStatus(game.turn()===userColor?'Your turn. Make a move.':'Your AI is thinking…');
  startClock();
  if(game.turn()!==userColor) requestAiMove();
}
function chooseTime(seconds,inc) {
  baseSeconds=Math.max(60,Math.min(10800,seconds|0)); increment=Math.max(0,Math.min(60,inc|0));
  document.querySelectorAll('.time-preset').forEach(b=>b.classList.toggle('selected',+b.dataset.time===baseSeconds&&+b.dataset.inc===increment));
  $('custom-minutes').value=Math.round(baseSeconds/60); $('custom-increment').value=increment;
  if(started) showStatus('Time control updated. Start a new game to apply it.');
}
function updateProfileUI() {
  const base=styleProfile?.games||0, total=base+importedGames;
  const live=base+importedLive;
  $('trained-games').textContent=total;
  $('live-games').textContent=live;
  $('profile-status').textContent=total?total+' GAMES':'NO GAMES YET';
  $('profile-count').textContent=total?total+' GAMES IN PROFILE':'IMPORT GAMES TO TRAIN';
  $('style-level').textContent=total?'PERSONAL':'STARTER';
  const first=styleProfile?.whiteOpenings?.[0]?.[0]||'d4';
  $('opening-pref').textContent=first;
  $('model-note').textContent=total
    ? 'Core style from '+base+' Live Chess games; opening repertoire from '+(styleProfile?.openingSummary?.openingGames||base)+' archive games'+(importedGames?' plus '+importedGames+' locally imported games':'')+'. It prioritises your recorded choices with a tactical safety check.'
    : 'Import your PGN games to personalise the move choices.';
  $('opening-bars').textContent=total
    ? 'White: London '+(styleProfile?.openingSummary?.londonStarts||0)+' games; Queen’s Gambit '+(styleProfile?.openingSummary?.queensGambitStarts||0)+'. Black: King’s Indian-style move orders '+(styleProfile?.openingSummary?.kingsIndianStarts||0)+'. The AI uses opening sequences from all '+(styleProfile?.openingSummary?.openingGames||base)+' archive games.'
    : 'Import PGN games to build your opening fingerprint.';
}
function train(pgnTexts) {
  model=new Map(); importedGames=0; importedLive=0;
  for(const text of pgnTexts) {
    const chunks=text.split(/(?=\[Event\s)/g).filter(x=>/^\s*\[Event\s/m.test(x));
    for(const pgn of chunks) try {
      const headers={}; for(const m of pgn.matchAll(/^\[(\w+) "([^"]*)"]$/gm)) headers[m[1]]=m[2];
      const side=(headers.White||'').toLowerCase()===PLAYER.toLowerCase()?'w':(headers.Black||'').toLowerCase()===PLAYER.toLowerCase()?'b':null;
      if(!side) continue;
      const parsed=new Chess(); parsed.loadPgn(pgn,{strict:false});
      const replay=new Chess();
      for(const move of parsed.history({verbose:true})) {
        if(move.color===side) {
          const k=positionKey(replay.fen()), list=model.get(k)||[];
          list.push({from:move.from,to:move.to,promotion:move.promotion}); model.set(k,list);
        }
        replay.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});
      }
      importedGames++; if(/live chess/i.test(headers.Event||'')) importedLive++;
    } catch(error) { console.warn('Skipped an unreadable PGN game:',error); }
  }
  updateProfileUI();
}
async function loadProfile() {
  let saved=[]; try{saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');}catch{}
  train(saved);
  try {
    const response=await fetch('./training-profile.json?v=5',{cache:'no-store'});
    if(response.ok) {
      styleProfile=await response.json();
      profileContext=new Map((styleProfile.context||[]).map(([key,items])=>[key,new Map(items)]));
    }
  } catch(error) { console.warn('Bundled style profile could not be loaded:',error); }
  updateProfileUI();
}
function bindEvents() {
  $('time-presets').addEventListener('click',e=>{const b=e.target.closest('[data-time]');if(b)chooseTime(+b.dataset.time,+b.dataset.inc);});
  $('apply-custom').addEventListener('click',()=>chooseTime((+$('custom-minutes').value||10)*60,+$('custom-increment').value||0));
  $('new-game-button').addEventListener('click',startGame);
  $('player-color').addEventListener('change',()=>{const v=$('player-color').value;userColor=v==='random'?(Math.random()<.5?'w':'b'):v;startGame();});
  $('flip-board').addEventListener('click',()=>{flipped=!flipped;render();});
  $('theme-select').addEventListener('change',e=>document.body.dataset.theme=e.target.value);
  $('sound-toggle').addEventListener('click',()=>{sound=!sound;$('sound-toggle').classList.toggle('sound-off',!sound);if(sound)beep(620);});
  $('undo-button').addEventListener('click',()=>{
    if(!game.history().length||ended)return;
    generation++;clearTimeout(window.mirrorAiTimeout);clearTimeout(window.mirrorAiWatchdog);aiThinking=false;
    const undoPlies=Math.min(game.history().length,game.turn()===userColor?2:1);
    const restoreIndex=Math.max(0,clockHistory.length-undoPlies);
    const restore=clockHistory[restoreIndex]||{w:baseSeconds*1000,b:baseSeconds*1000};
    game.undo();
    if(undoPlies===2&&game.history().length)game.undo();
    clockHistory=clockHistory.slice(0,restoreIndex);
    clocks={...restore};lastTick=performance.now();selected=null;targets=[];render();
    if(game.turn()!==userColor)requestAiMove();else showStatus('Move taken back. Your turn.');
  });
  $('resign-button').addEventListener('click',()=>{if(started&&!ended){ended=true;generation++;clearTimeout(window.mirrorAiTimeout);aiThinking=false;stopClock();showStatus('You resigned.');render();}});
  $('copy-pgn').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(game.pgn());showStatus('PGN copied to clipboard.');}catch{showStatus('Clipboard unavailable in this browser.');}});
  $('pgn-upload').addEventListener('change',async e=>{
    const files=[...e.target.files]; if(!files.length)return;
    let saved=[];try{saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');}catch{}
    for(const file of files){const text=await file.text();if(text.includes('[Event'))saved.push(text);}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(saved));await loadProfile();$('import-status').textContent='Imported '+files.length+' file(s). Stored only in this browser.';}
    catch{$('import-status').textContent='Storage is full. Try a smaller PGN export.';}
    e.target.value='';
  });
  $('cancel-promotion').addEventListener('click',()=>{$('promotion-modal').hidden=true;pendingPromotion=null;});
}
async function init() {
  bindEvents();
  chooseTime(600,0);
  await loadProfile();
  document.addEventListener('visibilitychange',()=>syncClock());
  window.addEventListener('focus',syncClock);
  window.addEventListener('pageshow',syncClock);
  startGame();
}
init();
