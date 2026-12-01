import {useEffect,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {ChevronDown,FileText,MessageSquareText} from 'lucide-react';
import {motion} from 'framer-motion';
import useMotionPreference from '../../hooks/useMotionPreference';
import ExpertClauseFeedback from './ExpertClauseFeedback';

export default function ReviewClauses({review,children}) {
  const clauses=review.version.contentJson.clauses;
  const reduced=useMotionPreference();
  const firstClauseId=clauses[0]?.id;
  const {hash}=useLocation();
  const linkedClauseId=hash.startsWith('#clause-')?clauses.find(clause=>clause.id===Number(hash.slice('#clause-'.length)))?.id:null;
  const [view,setView]=useState(()=>review.canReview||linkedClauseId?'agreement':'feedback');
  const [expanded,setExpanded]=useState(()=>new Set([
    ...review.annotations.map(note=>note.clauseId),
    ...(review.canReview&&firstClauseId?[firstClauseId]:[]),
  ]));
  const allExpanded=clauses.length>0&&clauses.every(clause=>expanded.has(clause.id));

  useEffect(()=>{
    if(review.canReview&&firstClauseId){setView('agreement');setExpanded(current=>current.size?current:new Set([firstClauseId]));}
  },[review.canReview,firstClauseId]);

  useEffect(()=>{
    if(linkedClauseId){setView('agreement');setExpanded(current=>current.has(linkedClauseId)?current:new Set([...current,linkedClauseId]));}
  },[hash,linkedClauseId]);

  function toggle(id,open) {
    setExpanded(current=>{
      if(current.has(id)===open)return current;
      const next=new Set(current);
      if(open)next.add(id);else next.delete(id);
      return next;
    });
  }

  function readClause(id) {
    setView('agreement');
    setExpanded(current=>new Set([...current,id]));
    requestAnimationFrame(()=>document.getElementById(`clause-${id}`)?.scrollIntoView({block:'start',behavior:reduced?'instant':'smooth'}));
  }

  return <section aria-label="Agreement clauses" className="my-6">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <MessageSquareText size={17} aria-hidden="true" className="text-[#829477] dark:text-[#a1b394]" />
        <h2 className="text-sm font-semibold">Clause-by-clause review</h2>
      </div>
      {view==='agreement'&&<button type="button" className="rounded-md px-2 py-1 text-xs font-medium text-[#66805b] hover:bg-[#edf2e8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] dark:text-[#acc39e] dark:hover:bg-[#273323]" onClick={()=>setExpanded(allExpanded?new Set():new Set(clauses.map(clause=>clause.id)))}>
        {allExpanded?'Collapse all':'Expand all'}
      </button>}
    </div>
    <nav aria-label="Review content" className="mb-3 flex flex-wrap gap-2">
      <button type="button" aria-pressed={view==='feedback'} onClick={()=>setView('feedback')} className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] ${view==='feedback'?'border-[#c5d9e7] bg-[#eaf2f8] text-[#4f758e] dark:border-[#49647b] dark:bg-[#2a4052] dark:text-[#c3deef]':'border-[#e1e6da] text-[#7b8b6f] dark:border-[#3a4732] dark:text-[#a6b69b]'}`}><MessageSquareText size={14} aria-hidden="true"/>Expert feedback<span className="rounded-md bg-black/5 px-1.5 py-0.5 text-[10px] tabular-nums dark:bg-white/5">{review.annotations.length}</span></button>
      <button type="button" aria-pressed={view==='agreement'} onClick={()=>setView('agreement')} className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] ${view==='agreement'?'border-[#cddac4] bg-[#eef3e8] text-[#5c7950] dark:border-[#4b6040] dark:bg-[#2b3b23] dark:text-[#c5d9b5]':'border-[#e1e6da] text-[#7b8b6f] dark:border-[#3a4732] dark:text-[#a6b69b]'}`}><FileText size={14} aria-hidden="true"/>Saved agreement</button>
    </nav>
    <p className="mb-4 text-xs leading-5 text-[#7f8e73] dark:text-[#a4b497]">{view==='feedback'?`Comments and proposed edits from ${review.expertName||'your assigned expert'}.`:`Original agreement wording · Saved version ${review.versionNo}`}</p>
    {view==='feedback'&&(review.annotations.length>0?<div className="space-y-4">{clauses.filter(clause=>review.annotations.some(note=>note.clauseId===clause.id)).map(clause=><ExpertClauseFeedback key={clause.id} clause={clause} notes={review.annotations.filter(note=>note.clauseId===clause.id)} expertName={review.expertName} profilePhotoUrl={review.expertProfilePhotoUrl} onReadClause={readClause}/>)}</div>:<div className="rounded-2xl border border-[#d8e2e9] bg-[#f7fafc] p-6 text-center dark:border-[#344a5b] dark:bg-[#192832]"><MessageSquareText size={22} aria-hidden="true" className="mx-auto mb-3 text-[#92adbf] dark:text-[#91b4ce]"/><h3 className="text-sm font-medium text-[#5b7a8f] dark:text-[#c2d9e9]">No expert comments on clauses yet</h3><p className="mx-auto mt-2 max-w-md text-xs leading-6 text-[#7b919f] dark:text-[#9db9cb]">{review.review?'The expert’s overall feedback is in the review summary above.':'Comments and suggested changes will appear here when the expert adds them.'}</p></div>)}
    <div hidden={view!=='agreement'} className="overflow-hidden rounded-2xl border border-[#dfe5d7] bg-white dark:border-[#35432f] dark:bg-[#1b231c]">
      {clauses.map((clause,index)=>{
        const notes=review.annotations.filter(note=>note.clauseId===clause.id);
        const open=expanded.has(clause.id);
        return <div key={clause.id} id={`clause-${clause.id}`} data-review-clause className="scroll-mt-24 border-b border-[#e7ebe1] last:border-b-0 dark:border-[#35402f]">
          <h3>
          <button type="button" id={`clause-toggle-${clause.id}`} aria-expanded={open} aria-controls={`clause-content-${clause.id}`} onClick={()=>toggle(clause.id,!open)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-[#f6f8f2] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#779779] dark:hover:bg-[#243021] sm:px-5">
            <span className="sr-only">Clause {index+1}: </span>
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f0f3ea] text-[11px] font-semibold tabular-nums text-[#809171] dark:bg-[#2b3825] dark:text-[#b0c39e]">{String(index+1).padStart(2,'0')}</span>
            <span className="min-w-0 flex-1 text-sm font-medium leading-5 text-[#3e4f37] dark:text-[#d6e1cd]">{clause.title}</span>
            {notes.length>0&&<span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e8f0f7] px-2 py-1 text-[10px] font-medium text-[#5b819b] dark:bg-[#2a4052] dark:text-[#bdd8eb]"><MessageSquareText size={11} aria-hidden="true" />{notes.length}<span className="hidden sm:inline"> expert note{notes.length===1?'':'s'}</span><span className="sr-only sm:hidden"> expert note{notes.length===1?'':'s'}</span></span>}
            <motion.span aria-hidden="true" initial={false} animate={{rotate:open?180:0}} transition={{duration:reduced?0:0.2,ease:'easeInOut'}} className="inline-flex shrink-0 text-[#8b9b80] dark:text-[#9eaf91]"><ChevronDown size={16}/></motion.span>
          </button>
          </h3>
          <motion.div id={`clause-content-${clause.id}`} role="region" aria-labelledby={`clause-toggle-${clause.id}`} aria-hidden={!open} inert={!open} initial={false} animate={{height:open?'auto':0,opacity:open?1:0}} transition={reduced?{duration:0}:{height:{duration:0.28,ease:[0.22,1,0.36,1]},opacity:{duration:0.18}}} className="overflow-hidden">
          <div className="border-t border-[#e7ebe1] bg-[#fbfcf8] p-4 dark:border-[#35402f] dark:bg-[#172016] sm:px-6 sm:py-5">
            <div className="max-w-[72ch] sm:pl-10">
              <p className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#849779] dark:text-[#a5b698]"><FileText size={13} aria-hidden="true"/>Original agreement wording</p>
              <p className="whitespace-pre-wrap break-words text-sm leading-7 text-[#64705a] dark:text-[#bfcbb4]">{clause.legalText}</p>
              {!review.canReview&&<p className="mt-4 text-xs leading-5 text-[#819276] dark:text-[#a4b798]">{notes.length?<button type="button" className="inline-flex items-center gap-1 font-medium text-[#668ba5] hover:underline dark:text-[#accfe7]" onClick={()=>setView('feedback')}><MessageSquareText size={13} aria-hidden="true"/>View expert feedback ({notes.length})</button>:'No expert comments on this clause.'}</p>}
              {review.canReview&&view==='agreement'&&notes.length>0&&<div className="mt-5 space-y-3" aria-label={`Feedback on ${clause.title}`}>
                <h4 className="text-xs font-semibold text-[#668ba5] dark:text-[#accfe7]">Expert feedback · {review.expertName||'Your saved notes'}</h4>
                {notes.map(note=><div key={note.annotationId} className={`rounded-r-xl border-l-2 p-4 ${note.annotationType==='ISSUE'?'border-[#b99759] bg-[#f5f0e4] dark:border-[#ac905d] dark:bg-[#302b1f]':'border-[#9bb58a] bg-[#edf2e6] dark:border-[#799464] dark:bg-[#263322]'}`}>
                  <p className="whitespace-pre-wrap break-words text-xs leading-6 text-[#536549] dark:text-[#c7d7bb]"><span className="font-semibold">{note.annotationType.replaceAll('_',' ')}:</span> {note.comment}</p>
                  {note.suggestedText&&<p className="mt-3 whitespace-pre-wrap break-words text-xs leading-6 text-[#68765e] dark:text-[#b1c2a3]"><span className="font-medium">Suggested wording:</span> {note.suggestedText}</p>}
                </div>)}
              </div>}
              {review.canReview&&<div className="mt-5 border-t border-[#e2e8d9] pt-4 dark:border-[#35432e]"><h4 className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#668ba5] dark:text-[#accfe7]"><MessageSquareText size={14} aria-hidden="true" />Write expert feedback</h4>{children(clause)}</div>}
            </div>
          </div>
          </motion.div>
        </div>;
      })}
    </div>
  </section>;
}
