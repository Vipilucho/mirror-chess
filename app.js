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
let pendingPromotion = null, generation = 0;

const positionKey = fen => fen.split(' ').slice(0,4).join(' ');
const formatTime = ms => { const s=Math.max(0,Math.ceil(ms/1000)); return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); };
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
  if(ended) return;
  const movingSide=game.turn();
  try { game.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})}); }
  catch { showStatus('That move is not legal.'); return; }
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
function evaluate(chess, perspective) {
  if(chess.isCheckmate()) return chess.turn()===perspective?-100000:100000;
  if(chess.isDraw()) return 0;
  const board=chess.board();
  let score=0, nonPawnMaterial=0, bishopPair={w:0,b:0};
  for(let r=0;r<8;r++) for(let f=0;f<8;f++) {
    const p=board[r][f]; if(!p) continue;
    if(p.type!=='p' && p.type!=='k') nonPawnMaterial+=VALUES[p.type];
    if(p.type==='b') bishopPair[p.color]++;
  }
  const phase=Math.min(1,nonPawnMaterial/5580);
  for(let r=0;r<8;r++) for(let f=0;f<8;f++) {
    const p=board[r][f]; if(!p) continue;
    const sign=p.color===perspective?1:-1;
    const center=3.5-(Math.abs(3.5-f)+Math.abs(3.5-r))/2;
    const advance=p.color==='w'?6-r:r-1;
    let positional=0;
    if(p.type==='p') {
      positional=advance*5+center*3;
      let passed=true;
      for(let rr=p.color==='w'?r-1:r+1;rr>=0&&rr<8;rr+=p.color==='w'?-1:1) {
        for(let ff=Math.max(0,f-1);ff<=Math.min(7,f+1);ff++) {
          const blocker=board[rr][ff];
          if(blocker&&blocker.color!==p.color&&blocker.type==='p') passed=false;
        }
      }
      if(passed) positional+=advance*7;
    }
    if(p.type==='n') positional=center*18;
    if(p.type==='b') positional=center*11;
    if(p.type==='r') {
      const filePawns=board.reduce((n,row)=>n+(row[f]?.type==='p'?1:0),0);
      if(filePawns===0) positional+=18;
      else if(filePawns===1) positional+=8;
      if((p.color==='w'&&r===1)||(p.color==='b'&&r===6)) positional+=18;
    }
    if(p.type==='q') positional=center*3;
    if(p.type==='k') {
      if(phase>.35) {
        positional-=center*(22*phase);
        if((p.color==='w'&&r===7)||(p.color==='b'&&r===0)) positional+=12;
        if((p.color==='w'&&r===7&&(f===6||f===2))||(p.color==='b'&&r===0&&(f===6||f===2))) positional+=24;
      } else positional+=center*24*(1-phase);
    }
    score+=sign*(VALUES[p.type]+positional);
  }
  for(const color of ['w','b']) if(bishopPair[color]>=2) score+=(color===perspective?1:-1)*28;
  if(chess.isCheck()) score+=(chess.turn()===perspective?-35:35);
  return score;
}
function moveOrder(m) {
  return (m.captured?VALUES[m.captured]*10-VALUES[m.piece]:0)
    +(m.promotion?9000:0)+(m.san?.includes('#')?100000:0)+(m.san?.includes('+')?35:0);
}
function sortedMoves(chess, moves) { return moves.sort((a,b)=>moveOrder(b)-moveOrder(a)); }
function quiescence(chess, alpha, beta, perspective, remaining=4) {
  if(chess.isGameOver()) return evaluate(chess,perspective);
  const maximizing=chess.turn()===perspective, inCheck=chess.isCheck();
  const stand=evaluate(chess,perspective);
  if(remaining<=0) return stand;
  let best=stand;
  if(!inCheck) {
    if(maximizing) { if(stand>=beta) return stand; alpha=Math.max(alpha,stand); }
    else { if(stand<=alpha) return stand; beta=Math.min(beta,stand); }
  } else best=maximizing?-Infinity:Infinity;
  const moves=sortedMoves(chess,chess.moves({verbose:true}).filter(m=>inCheck||m.captured||m.promotion||m.san.includes('+')||m.san.includes('#')));
  if(!moves.length) return inCheck?evaluate(chess,perspective):stand;
  for(const m of moves) {
    chess.move({from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{})});
    const value=quiescence(chess,alpha,beta,perspective,remaining-1);
    chess.undo();
    if(maximizing) { best=Math.max(best,value); alpha=Math.max(alpha,best); }
    else { best=Math.min(best,value); beta=Math.min(beta,best); }
    if(beta<=alpha) break;
  }
  return best;
}
function minimax(chess, depth, alpha, beta, perspective) {
  if(chess.isGameOver()) return evaluate(chess,perspective);
  if(depth<=0) return quiescence(chess,alpha,beta,perspective);
  const maximizing=chess.turn()===perspective;
  const moves=sortedMoves(chess,chess.moves({verbose:true}));
  if(!moves.length) return evaluate(chess,perspective);
  let best=maximizing?-Infinity:Infinity;
  for(const m of moves) {
    chess.move({from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{})});
    const value=minimax(chess,depth-1,alpha,beta,perspective);
    chess.undo();
    if(maximizing) { best=Math.max(best,value); alpha=Math.max(alpha,best); }
    else { best=Math.min(best,value); beta=Math.min(beta,best); }
    if(beta<=alpha) break;
  }
  return best;
}
function imitationBonus(move, history, aiColor) {
  let counts=null;
  if(history.length===0&&aiColor==='w'&&styleProfile?.whiteOpenings?.length) {
    counts=new Map(styleProfile.whiteOpenings.map(([san,n])=>[san,n]));
  } else if(history.length===1&&aiColor==='b'&&styleProfile?.blackResponses?.[history[0]]) {
    counts=new Map(styleProfile.blackResponses[history[0]]);
  } else {
    counts=profileContext.get(history.length+'|'+history.slice(-4).join(' '))||null;
  }
  let bonus=0;
  if(counts) {
    const max=Math.max(0,...counts.values()), count=counts.get(move.san)||0;
    if(count&&max) bonus=(history.length<=24?260:115)*(count/max)+Math.min(24,Math.log2(count+1)*5);
  }
  const personal=model.get(positionKey(game.fen()))||[];
  const ownCount=personal.filter(m=>m.from===move.from&&m.to===move.to&&(m.promotion||'')===(move.promotion||'')).length;
  if(ownCount) bonus=Math.max(bonus,45+Math.min(25,ownCount*3));
  return bonus;
}
function chooseAiMove() {
  const legal=game.moves({verbose:true});
  if(!legal.length) return null;
  const aiColor=game.turn(), history=game.history();
  const scored=[];
  let alpha=-Infinity;
  for(const move of sortedMoves(game,legal)) {
    game.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});
    const score=minimax(game,2,alpha,Infinity,aiColor);
    game.undo();
    const kingWalk=move.piece==='k'&&!game.isCheck()&&!move.flags.includes('k')&&!move.flags.includes('q')?85:0;
    scored.push({move,score,style:imitationBonus(move,history,aiColor)-kingWalk});
    alpha=Math.max(alpha,score-180);
  }
  const bestEngine=Math.max(...scored.map(x=>x.score));
  const styleWindow=history.length<=24&&scored.some(x=>x.style>0)?300:170;
  const safe=scored.filter(x=>x.score>=bestEngine-styleWindow);
  safe.sort((a,b)=>(b.score+b.style+(Math.random()-.5)*3)-(a.score+a.style+(Math.random()-.5)*3));
  return safe[0].move;
}
function requestAiMove() {
  if(ended || !started || game.turn()===userColor || aiThinking) return;
  aiThinking=true; showStatus('Your chess double is thinking…'); render();
  const ticket=++generation;
  window.mirrorAiTimeout=setTimeout(()=>{
    if(ticket!==generation || ended || !started || game.turn()===userColor) { aiThinking=false; return; }
    let move=null;
    try {
      move=chooseAiMove();
    } catch (error) {
      console.error('Mirror Chess AI search failed:',error);
      const legal=game.moves({verbose:true});
      move=legal.length?legal[0]:null;
      showStatus('AI search hiccup. Making a legal move…','warning');
    }
    aiThinking=false;
    if(move) makeMove(move,false);
    else finishIfNoMoves();
  },120);
}
function finishIfNoMoves() {
  if(game.isGameOver()) { ended=true; stopClock(); showStatus(game.isCheckmate()?'Checkmate.':'Draw.'); render(); }
}
function stopClock(){if(timer){clearInterval(timer);timer=null;}}
function startClock() {
  stopClock(); lastTick=performance.now();
  timer=setInterval(()=>{
    if(!started||ended) return;
    const now=performance.now(), elapsed=Math.min(1000,now-lastTick); lastTick=now;
    const side=game.turn(); clocks[side]-=elapsed;
    if(clocks[side]<=10000 && clocks[side]>0 && !window['warned_'+side]) {window['warned_'+side]=true;beep(760);}
    if(clocks[side]<=0){clocks[side]=0;ended=true;aiThinking=false;generation++;stopClock();showStatus((side==='w'?'Black':'White')+' wins on time.');beep(180);}
    setActiveClocks();
  },100);
}
function startGame() {
  generation++; clearTimeout(window.mirrorAiTimeout); aiThinking=false;
  game=new Chess(); started=true; ended=false; selected=null; targets=[]; pendingPromotion=null;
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
    const response=await fetch('./training-profile.json?v=3',{cache:'no-store'});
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
    generation++;clearTimeout(window.mirrorAiTimeout);aiThinking=false;
    game.undo();
    if(game.turn()!==userColor && game.history().length) game.undo();
    clocks={w:baseSeconds*1000,b:baseSeconds*1000};selected=null;targets=[];render();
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
  startGame();
}
init();
