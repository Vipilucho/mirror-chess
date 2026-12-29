import fs from 'node:fs';

const app=fs.readFileSync('app.js','utf8');
const worker=fs.readFileSync('ai-worker.js','utf8');
const html=fs.readFileSync('index.html','utf8');
const profile=JSON.parse(fs.readFileSync('training-profile.json','utf8'));

const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const duplicateIds=ids.filter((id,i)=>ids.indexOf(id)!==i);
const missingIds=[...new Set([...app.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]).filter(id=>!ids.includes(id)))];

const checks={
  profileVersion:profile.v>=3,
  liveGames:profile.games===352,
  archiveGames:profile.openingSummary?.openingGames===435,
  moveContexts:profile.context?.length>=3000,
  londonData:profile.openingSummary?.londonStarts>0,
  queensGambitData:profile.openingSummary?.queensGambitStarts>0,
  kingsIndianData:profile.openingSummary?.kingsIndianStarts>0,
  appUsesCurrentProfile:app.includes('training-profile.json?v=5'),
  appLoadsWorker:app.includes("new Worker('./ai-worker.js?v=2',{type:'module'})"),
  workerHasIterativeSearch:worker.includes('for(let depth=1;depth<=maxDepth;depth++)'),
  workerHasAlphaBeta:worker.includes('if(alpha>=beta)break'),
  workerHasQuiescence:worker.includes('function quiescence'),
  clockUsesElapsedTime:app.includes('elapsed=Math.max(0,now-lastTick)'),
  clockSyncsOnMoves:app.includes('if(ended||!syncClock()) return'),
  clockIncrement:app.includes('clocks[movingSide]+=increment*1000'),
  noOldMainThreadSearch:!app.includes('function chooseAiMove(')&&!app.includes('function minimax('),
  noMissingDomIds:missingIds.length===0,
  noDuplicateDomIds:duplicateIds.length===0,
  htmlUsesCurrentApp:html.includes('app.js?v=10'),
  workerUsesFullWindowRootScores:worker.includes('-negamax(chess,depth-1,-Infinity,Infinity)'),
  workerUsesBoundedStyleBias:worker.includes('(ply<=24?48:24)'),
  aiHasStuckWorkerFallback:app.includes('mirrorAiWatchdog')&&app.includes('},4200);'),
  workerHonorsFastBudgets:worker.includes('Math.max(35,Math.min(2800,data.budget||2200))')&&app.includes('Math.max(35,Math.min(2600,clocks[game.turn()]*.16,clocks[game.turn()]-150))'),
  clockShowsTenths:app.includes('safe<10000'),
  clockResumesAcrossTabChanges:app.includes("document.addEventListener('visibilitychange',()=>syncClock())"),
  moveArrivalAnimation:app.includes("cell.classList.add('move-arrival')")&&fs.readFileSync('styles.css','utf8').includes('@keyframes piece-travel'),
  aiThinkingIndicator:app.includes("classList.toggle('thinking',aiThinking&&!ended)")&&fs.readFileSync('styles.css','utf8').includes('@keyframes bot-breathe')
};
const failed=Object.entries(checks).filter(([,ok])=>!ok);
if(failed.length){
  console.error('Mirror Chess checks failed:',failed.map(([name])=>name).join(', '));
  process.exit(1);
}
console.log('Mirror Chess checks passed:',Object.keys(checks).length);
