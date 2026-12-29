import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';

const VALUE={p:100,n:325,b:335,r:500,q:950,k:0};
let deadline=0,nodes=0,tt=new Map(),profile=null,history=[];
class SearchTimeout extends Error {}
function checkTime(){ if((nodes&127)===0&&Date.now()>=deadline) throw new SearchTimeout(); }
function evaluate(chess){
  if(chess.isCheckmate()) return -100000;
  if(chess.isDraw()) return 0;
  const board=chess.board(), us=chess.turn();
  let score=0, material=0, bishops={w:0,b:0};
  const pawns={w:[],b:[]};
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){
    const p=board[r][f];if(!p)continue;
    if(p.type!=='p'&&p.type!=='k')material+=VALUE[p.type];
    if(p.type==='b')bishops[p.color]++;
    if(p.type==='p')pawns[p.color].push([r,f]);
  }
  const phase=Math.min(1,material/5600);
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){
    const p=board[r][f];if(!p)continue;
    const sign=p.color===us?1:-1;
    const center=3.5-(Math.abs(3.5-f)+Math.abs(3.5-r))/2;
    const advance=p.color==='w'?6-r:r-1;
    let pos=0;
    if(p.type==='p'){
      pos=advance*7+center*3;
      let passed=true;
      for(const [rr,ff] of pawns[p.color==='w'?'b':'w']){
        if(Math.abs(ff-f)<=1&&(p.color==='w'?rr<r:rr>r)){passed=false;break;}
      }
      if(passed)pos+=Math.max(0,advance)*9;
      const sameFile=pawns[p.color].filter(x=>x[1]===f).length;
      if(sameFile>1)pos-=12*(sameFile-1);
      const isolated=!pawns[p.color].some(x=>Math.abs(x[1]-f)===1);
      if(isolated)pos-=10;
    }
    if(p.type==='n')pos=center*21;
    if(p.type==='b')pos=center*13;
    if(p.type==='r'){
      const filePawns=board.reduce((n,row)=>n+(row[f]?.type==='p'?1:0),0);
      if(filePawns===0)pos+=22;else if(filePawns===1)pos+=10;
      if((p.color==='w'&&r===1)||(p.color==='b'&&r===6))pos+=20;
    }
    if(p.type==='q')pos=center*4;
    if(p.type==='k'){
      if(phase>.35){
        pos-=center*(25*phase);
        if((p.color==='w'&&r===7)||(p.color==='b'&&r===0))pos+=14;
        if((p.color==='w'&&r===7&&(f===6||f===2))||(p.color==='b'&&r===0&&(f===6||f===2)))pos+=32;
      }else pos+=center*27*(1-phase);
    }
    score+=sign*(VALUE[p.type]+pos);
  }
  if(bishops.w>=2)score+=(us==='w'?1:-1)*30;
  if(bishops.b>=2)score+=(us==='b'?1:-1)*30;
  if(chess.isCheck())score-=32;
  return score;
}
function moveOrder(m,ttMove){
  return (m.from+m.to===ttMove?1000000:0)
    +(m.captured?10000+VALUE[m.captured]*10-VALUE[m.piece]:0)
    +(m.promotion?9000:0)+(m.san?.includes('#')?100000:0)
    +(m.san?.includes('+')?80:0);
}
function ordered(chess,moves,ttMove=''){
  return moves.sort((a,b)=>moveOrder(b,ttMove)-moveOrder(a,ttMove));
}
function quiescence(chess,alpha,beta,left=4){
  nodes++;checkTime();
  if(chess.isGameOver())return evaluate(chess);
  const check=chess.isCheck(), stand=evaluate(chess);
  if(left<=0)return stand;
  if(!check){
    if(stand>=beta)return stand;
    alpha=Math.max(alpha,stand);
  }
  let best=check?-Infinity:stand;
  const moves=ordered(chess,chess.moves({verbose:true}).filter(m=>check||m.captured||m.promotion||m.san.includes('+')||m.san.includes('#')));
  for(const m of moves){
    chess.move({from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{})});
    const score=-quiescence(chess,-beta,-alpha,left-1);
    chess.undo();
    if(score>best)best=score;
    if(score>alpha)alpha=score;
    if(alpha>=beta)break;
  }
  return best;
}
function negamax(chess,depth,alpha,beta,ply=0){
  nodes++;checkTime();
  if(chess.isGameOver())return evaluate(chess);
  if(depth<=0)return quiescence(chess,alpha,beta,4);
  const key=chess.fen(), cached=tt.get(key);
  let ttMove='';
  if(cached){
    ttMove=cached.move||'';
    if(cached.depth>=depth){
      if(cached.flag==='exact')return cached.score;
      if(cached.flag==='lower')alpha=Math.max(alpha,cached.score);
      else if(cached.flag==='upper')beta=Math.min(beta,cached.score);
      if(alpha>=beta)return cached.score;
    }
  }
  const originalAlpha=alpha, originalBeta=beta, moves=ordered(chess,chess.moves({verbose:true}),ttMove);
  if(!moves.length)return evaluate(chess);
  let best=-Infinity,bestMove='';
  for(const m of moves){
    chess.move({from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{})});
    const score=-negamax(chess,depth-1,-beta,-alpha,ply+1);
    chess.undo();
    if(score>best){best=score;bestMove=m.from+m.to+(m.promotion||'');}
    alpha=Math.max(alpha,score);
    if(alpha>=beta)break;
  }
  const flag=best<=originalAlpha?'upper':best>=originalBeta?'lower':'exact';
  tt.set(key,{depth,score:best,flag,move:bestMove});
  if(tt.size>50000)tt.clear();
  return best;
}
function styleBonus(move,ply,aiColor){
  const san=move.san;
  const key=ply+'|'+history.slice(-4).join(' ');
  let counts=null;
  if(ply===0&&aiColor==='w')counts=new Map(profile?.whiteOpenings||[]);
  else if(ply===1&&aiColor==='b')counts=new Map(profile?.blackResponses?.[history[0]]||[]);
  else counts=profile?.contextMap?.get(key)||null;
  let bonus=0;
  if(counts){
    const max=Math.max(0,...counts.values()),count=counts.get(san)||0;
    if(count&&max)bonus=(ply<=24?48:24)*(count/max)+Math.min(10,Math.log2(count+1)*2);
  }
  if(profile?.personalMoves?.includes(move.from+move.to+(move.promotion||'')))bonus=Math.max(bonus,38);
  return bonus;
}
function pick(chess){
  const legal=chess.moves({verbose:true});
  if(!legal.length)return null;
  const aiColor=chess.turn(), start=Date.now();
  const candidates=legal.map(m=>({move:m,style:styleBonus(m,history.length,aiColor),score:-Infinity}));
  candidates.sort((a,b)=>b.style-a.style);
  let best=candidates[0], completedDepth=0, preferred=best.move;
  const maxDepth=9;
  for(let depth=1;depth<=maxDepth;depth++){
    const orderedCandidates=candidates.slice().sort((a,b)=>b.style-a.style);
    let alpha=-Infinity, iterationBest=null;
    try{
      for(const item of orderedCandidates){
        checkTime();
        const m=item.move;
        chess.move({from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{})});
        const score=-negamax(chess,depth-1,-Infinity,Infinity);
        chess.undo();
        item.score=score;
        if(!iterationBest||score>iterationBest.score)iterationBest=item;
        alpha=Math.max(alpha,score);
      }
    }catch(e){
      if(!(e instanceof SearchTimeout))throw e;
      break;
    }
    if(iterationBest){
      completedDepth=depth;
      const engineBest=Math.max(...candidates.map(x=>x.score));
      const safe=candidates.filter(x=>x.score>=engineBest-260);
      safe.sort((a,b)=>(b.score+b.style+(Math.random()*5))-(a.score+a.style+(Math.random()*5)));
      best=safe[0]||iterationBest;
      preferred=best.move;
    }
    if(Date.now()-start>deadline-start-80)break;
  }
  return {move:preferred,depth:completedDepth,nodes,elapsed:Date.now()-start};
}
self.onmessage=e=>{
  try{
    const data=e.data;
    const chess=new Chess(data.fen);
    history=data.history||[];
    profile=data.profile||{};
    profile.contextMap=new Map((profile.context||[]).map(([k,v])=>[k,new Map(v)]));
    profile.personalMoves=data.personalMoves||[];
    nodes=0;tt=new Map();deadline=Date.now()+Math.max(35,Math.min(2800,data.budget||2200));
    const result=pick(chess);
    self.postMessage({id:data.id,move:result?.move?{from:result.move.from,to:result.move.to,promotion:result.move.promotion||null}:null,depth:result?.depth||0,nodes:result?.nodes||nodes,elapsed:result?.elapsed||0});
  }catch(error){
    self.postMessage({id:e.data?.id,error:String(error?.message||error)});
  }
};
