import{useEffect,useRef,useState}from'react';
import{createRoot}from'react-dom/client';
import{initial,run,get,complete as tab,relink,upgrade,save,type State}from'./engine';
import{missions}from'./missions';
import{lessons,type Lesson}from'./curriculum';
import{phase01}from'./phase01';
import{phase02}from'./phase02';
import{phase03}from'./phase03';
import{phase04_05}from'./phase04-05';
import{phase05}from'./phase05';
import{phase06}from'./phase06';
import{phase07}from'./phase07';
import{phase08}from'./phase08';
import{phase09}from'./phase09';
import{phase10}from'./phase10';
import{phase11}from'./phase11';
import{phase12}from'./phase12';
import{phase13}from'./phase13';
import{phase14}from'./phase14';
import'./style.css';
const items:Lesson[]=[...lessons,...phase01,...phase02,...phase03,...phase04_05,...phase05,...phase06,...phase07,...phase08,...phase09,...phase10,...phase11,...phase12,...phase13,...phase14,...missions.map(m=>({...m,group:'Practice missions',text:[m.learn]}))];
const groups=[...new Set(items.map(x=>x.group))];
const KEY='linuxforge-v1';
function load():{state:State;done:string[]}{
 try{const v=JSON.parse(localStorage.getItem(KEY)!);if(Array.isArray(v.done)){relink(v.state);get(v.state,v.state.cwd);v.state.vars??=initial().vars;v.state.history??=[];v.state.status??=0;upgrade(v.state);return v}}catch{}
 return{state:initial(),done:[]}}
function PermCalc(){const[m,setM]=useState(0o640);return<fieldset><legend>Permission calculator</legend>
 {['owner','group','others'].map((w,i)=><span key={w}>{w}: {['r','w','x'].map((c,j)=>{const bit=(4>>j)<<(6-3*i);return<label key={c}><input type="checkbox" aria-label={`${w} ${c}`} checked={!!(m&bit)} onChange={()=>setM(m^bit)}/>{c} </label>})}</span>)}
 <output>chmod {m.toString(8).padStart(3,'0')} = {Array.from({length:9},(_,k)=>m&(256>>k)?'rwx'[k%3]:'-').join('')}</output></fieldset>}
function App(){
 const[data,setData]=useState(load),[at,setAt]=useState(0),[picks,setPicks]=useState<Record<string,number>>({}),[line,setLine]=useState(''),[log,setLog]=useState('Simulated Linux terminal. Type help.\n'),[hist,setHist]=useState<string[]>([]),[pos,setPos]=useState(0);
 const end=useRef<HTMLDivElement>(null),m=items[at],pick=picks[m.id];
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch{}},[data]);
 useEffect(()=>{end.current?.scrollIntoView({block:'nearest'})},[log]);
 const complete=(x:Lesson)=>data.done.includes(x.id)&&(!x.quiz||data.done.includes('q:'+x.id));
 const add=(ids:string[])=>setData(d=>({...d,done:[...new Set([...d.done,...ids])]}));
 const prompt=`student@forge:/${data.state.cwd.join('/')}$`;
 const[ed,setEd]=useState<{path:string;root:boolean;text:string;saved:string;msg:string}|null>(null);
 const WARN='Unsaved changes. Press Close again to discard them.';
 function saveFile(){if(!ed)return;const text=ed.text&&!ed.text.endsWith('\n')?ed.text+'\n':ed.text,r=save(data.state,ed.path,text,ed.root);
  if(r.error){setEd({...ed,msg:'Not saved: '+r.error});return}
  setData(d=>({...d,state:r.state}));add(items.filter(x=>x.check(r.state)).map(x=>x.id));setEd({...ed,text,saved:text,msg:'Saved.'})}
 function enter(){
  if(line==='clear')setLog('');else{const r=run(data.state,line);const{edit,...state}=r.state;setData(d=>({...d,state}));if(edit){let text='';try{text=get(state,edit.path).data}catch{}setEd({...edit,text,saved:text,msg:''})}add(items.filter(x=>x.check(state)).map(x=>x.id));setLog(log+`${prompt} ${line}\n${r.output}`)}
  const h=line?[...hist,line]:hist;setHist(h);setPos(h.length);setLine('')}
 return<main>
  <header><h1>LinuxForge</h1><p>{items.filter(complete).length} of {items.length} complete</p></header>
  <section>
   {groups.map(g=><details key={g} open={m.group===g}><summary>{g}</summary><nav aria-label={g}>{items.map((x,i)=>x.group===g&&<button key={x.id} aria-pressed={i===at} onClick={()=>setAt(i)}>{x.title}{complete(x)?' ✓':''}</button>)}</nav></details>)}
   <h2>{m.title}</h2>{m.text.map(t=><p key={t}>{t}</p>)}
   {m.diagram&&<pre>{m.diagram}</pre>}
   {m.calc&&<PermCalc/>}
   {m.commands&&<ul>{m.commands.map(c=><li key={c}>{c}</li>)}</ul>}
   <p><b>{m.task}</b> {data.done.includes(m.id)&&<span role="status">Task done.</span>}</p>
   <details key={m.id}><summary>Show hint</summary><code>{m.hint}</code></details>
   {m.quiz&&<fieldset><legend>{m.quiz.q}</legend>{m.quiz.options.map((o,i)=><button key={o} onClick={()=>{setPicks({...picks,[m.id]:i});if(i===m.quiz!.answer)add(['q:'+m.id])}}>{o}</button>)}
    {pick!==undefined&&<p role="status">{pick===m.quiz.answer?'Correct. '+m.quiz.why:'Not quite. Reread the lesson and try again.'}</p>}</fieldset>}
   <p><button onClick={()=>{setEd(null);setData(d=>({...d,state:initial()}));setLog('Lab files reset. Progress kept.\n')}}>Reset lab files</button></p>
  </section>
  {ed?<div className="term"><p>Editing {ed.path}{ed.root?' as root':''}</p>
   <textarea aria-label="File editor" autoFocus spellCheck={false} autoCapitalize="off" value={ed.text} onChange={e=>setEd({...ed,text:e.target.value,msg:''})} onKeyDown={e=>{if(e.ctrlKey&&e.key==='s'){e.preventDefault();saveFile()}}}/>
   <button onClick={saveFile}>Save</button> <button onClick={()=>ed.text!==ed.saved&&ed.msg!==WARN?setEd({...ed,msg:WARN}):setEd(null)}>Close</button><p role="status">{ed.msg}</p></div>
  :<div className="term"><pre aria-live="polite">{log}</pre>
   <label><span>{prompt}</span><input aria-label="Terminal command" value={line} autoCapitalize="off" autoCorrect="off" spellCheck={false}
    onChange={e=>setLine(e.target.value)} onKeyDown={e=>{
     if(e.key==='Enter')enter();
     if(e.key==='Tab'&&line&&!e.shiftKey){e.preventDefault();const c=tab(data.state,line);setLine(c.line);if(c.list.length)setLog(log+`${prompt} ${line}\n${c.list.join('  ')}\n`)}
     if(e.ctrlKey&&e.key==='l'){e.preventDefault();setLog('')}
     if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();const n=Math.max(0,Math.min(hist.length,pos+(e.key==='ArrowUp'?-1:1)));setPos(n);setLine(hist[n]??'')}}}/></label><div ref={end}/></div>}
 </main>}
createRoot(document.getElementById('root')!).render(<App/>);
