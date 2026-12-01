import Avatar from '../Avatar';
import {Link} from 'react-router-dom';
import {ArrowDownRight,Quote} from 'lucide-react';

const labels={COMMENT:'Comment',ISSUE:'Issue to review',QUESTION:'Question',SUGGESTED_CHANGE:'Suggested change'};

export default function ExpertClauseFeedback({clause,notes,expertName,profilePhotoUrl,onReadClause}) {
  return <section className="rounded-2xl border border-[#d5e1eb] bg-[#f5f9fc] p-4 dark:border-[#354c5f] dark:bg-[#192832] sm:p-5">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-2.5">
        <Avatar name={expertName} src={profilePhotoUrl} className="h-8 w-8 text-[10px]"/>
        <div><h3 className="text-sm font-semibold text-[#3e5d72] dark:text-[#d2e5f3]">{clause.title}</h3><p className="mt-1 text-[11px] text-[#6c8494] dark:text-[#9bb7c9]">Feedback from {expertName||'your assigned expert'}</p></div>
      </div>
      <Link to={`#clause-${clause.id}`} onClick={()=>onReadClause(clause.id)} className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5b7c94] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] dark:text-[#a9cde5]">Read original clause<ArrowDownRight size={13} aria-hidden="true" /></Link>
    </div>
    <div className="space-y-4">
      {notes.map(note=><article key={note.annotationId} className="border-t border-[#dae5ed] pt-4 dark:border-[#344a5a]">
        <span className={`inline-block rounded-md px-2 py-1 text-[10px] font-semibold ${note.annotationType==='ISSUE'?'bg-[#f3e9cf] text-[#8c713d] dark:bg-[#493d26] dark:text-[#dfc996]':'bg-[#e6eef5] text-[#627f96] dark:bg-[#2a4052] dark:text-[#b3cfe3]'}`}>{labels[note.annotationType]||'Expert note'}</span>
        <p className="mt-2 max-w-[72ch] whitespace-pre-wrap break-words text-sm leading-7 text-[#526d80] dark:text-[#c2d8e7]">{note.comment}</p>
        {note.suggestedText&&<div className="mt-4 rounded-xl border border-[#d9e4ec] bg-white p-4 dark:border-[#3b5366] dark:bg-[#12212c]">
          <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#62839b] dark:text-[#b0cfe5]"><Quote size={14} aria-hidden="true" />Expert’s suggested wording</h4>
          <p className="max-w-[72ch] whitespace-pre-wrap break-words text-sm leading-7 text-[#587183] dark:text-[#c2d6e5]">{note.suggestedText}</p>
          <p className="mt-3 text-[10px] leading-5 text-[#788b99] dark:text-[#92adbf]">Proposed edit · Your saved agreement has not been changed.</p>
        </div>}
      </article>)}
    </div>
  </section>;
}
