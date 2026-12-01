import Avatar from '../components/Avatar';
import CollaborationPanel from '../components/CollaborationPanel';
import ReviewClauses from '../components/review/ReviewClauses';
import {ArrowLeft,ChevronDown,Info,Sparkles} from 'lucide-react';
import {useCallback,useEffect,useState} from 'react';
import {Link,useParams,useNavigate,useSearchParams,useLocation} from 'react-router-dom';
import {api,call} from '../api/client';
import useAsyncData from '../hooks/useAsyncData';
import Button from '../components/Button';
import StatusBadge from '../components/dashboard/StatusBadge';
import {useAuth} from '../auth/AuthContext';
import PageHeader from '../components/PageHeader';
import {LoadingState,ErrorState} from '../components/StatePanel';
import {PreReviewFindings} from '../components/ai/PreReviewPanel';
import ReviewConversation from '../components/ReviewConversation';
import {useShareChecklist} from '../components/ShareChecklist';
const input='block my-2 w-full rounded-lg border border-[#dfe3da] bg-transparent p-2 text-sm';
export function ReviewHistory({statuses=null,title,description}={}) {
 const [params,setParams]=useSearchParams();
 const {user}=useAuth();const {pathname}=useLocation();const [search,setSearch]=useState('');
 const expertMode=pathname.startsWith('/dashboard/expert/')||pathname==='/reviews'&&user?.role==='EXPERT';
 const rawView=params.get('view'),view=rawView==='review-history'?'past':['all','active','past'].includes(rawView)?rawView:'all';
 const stage=pathname.startsWith('/dashboard/expert/')
  ? pathname.endsWith('/active-reviews')?'active':/\/(completed-reviews|review-history)$/.test(pathname)?'completed':'pending'
  : ['completed-reviews','past','review-history'].includes(rawView)?'completed':['active-reviews','active'].includes(rawView)?'active':'pending';
 const expertPages={pending:{statuses:['pending'],title:'Review Requests',description:'New review invitations waiting for your response.',empty:'No pending review requests.'},active:{statuses:['accepted'],title:'Active Reviews',description:'Accepted agreements you are currently reviewing.',empty:'No active reviews. Accepted requests will appear here.'},completed:{statuses:['completed'],title:'Completed Reviews',description:'Your review portfolio, including client details and feedback for each saved agreement.',empty:'No completed reviews yet.'}};
 const page=expertPages[stage];
 const visibleStatuses=expertMode?page.statuses:statuses||({active:['pending','accepted'],past:['completed','rejected','cancelled','interrupted'],'review-history':['completed','rejected','cancelled','interrupted'],'active-reviews':['accepted'],'completed-reviews':['completed']}[rawView])||null;
 const load=useCallback(()=>api.reviewRequests(),[]),{data,loading,error,reload}=useAsyncData(load);
 const matchingStatus=(data||[]).filter(request=>(!expertMode||request.clientId!==user?.id)&&(!visibleStatuses||visibleStatuses.includes(request.status)));
 useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')reload();};const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);};},[reload]);
 const rows=matchingStatus.filter(request=>[request.clientName,request.expertName,request.documentTitle,String(request.versionNo||'')].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 return <div><PageHeader title={title||(expertMode?page.title:'Reviews')} description={description||(expertMode?page.description:'Track current requests and past expert feedback in one place. Each review refers to a specific saved agreement version.')}/>
 {!statuses&&!expertMode&&<nav aria-label="Review filters" className="mb-5 flex flex-wrap gap-2">{[['all','All reviews'],['active','Active'],['past','Past reviews']].map(([value,label])=><Button key={value} size="sm" variant={view===value?'primary':'outline'} aria-pressed={view===value} onClick={()=>{const next=new URLSearchParams(params);next.set('view',value);setParams(next);}}>{label}</Button>)}</nav>}
 <label className="mb-5 block max-w-md"><span className="sr-only">Search reviews</span><input aria-label="Search reviews" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search by client, agreement, or version" className="form-control"/></label>
 {loading&&!data?<LoadingState/>:error?<ErrorState message={error} onRetry={reload}/>:!rows.length?<p className="surface-card p-5 text-sm">{search?'No matching reviews.':expertMode?page.empty:visibleStatuses?'No reviews in this category yet.':'No review requests yet. Select a saved version to request one.'}</p>:<ul className="space-y-3">{rows.map(request=><ReviewCard key={request.id} request={request} viewerId={user?.id}>{request.available?<ClaimReview request={request} reload={reload} expertMode={expertMode}/>:<Button as={Link} to={`/reviews/${request.id}`} variant="outline" size="sm">Open review</Button>}</ReviewCard>)}</ul>}</div>;
}

function ReviewCard({request,viewerId,children}) {
 const ownRequest=request.clientId===viewerId;
 const name=request.available?'Available assignment':ownRequest?(request.expertName||'Awaiting expert'):(request.clientName||'Client name unavailable');
 const date=value=>value&&!Number.isNaN(new Date(value).getTime())?new Date(value).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):null;
 return <li className="rounded-2xl border border-[#dfe4d8] bg-white p-5 dark:border-[#39443a] dark:bg-[#1b231c]">
  <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><Avatar name={name} src={ownRequest?request.expertProfilePhotoUrl:request.clientProfilePhotoUrl} className="h-10 w-10 text-xs"/><div><p className="text-[10px] uppercase tracking-wide opacity-55">{request.available?'Not assigned':ownRequest?'Expert':'Client'}</p><h2 className="mt-0.5 text-base font-semibold">{name}</h2></div></div><StatusBadge status={request.status}/></div>
  <p className="mt-4 text-sm font-medium">{request.documentTitle} <span className="font-normal opacity-65">· Version {request.versionNo??'unavailable'}</span></p>
  {request.available?<p className="mt-2 text-xs opacity-65">Client details appear after you accept the assignment.</p>:request.description&&<p className="mt-2 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-5 opacity-70">{request.description}</p>}
  <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs opacity-60">{date(request.requestedAt)&&`Requested ${date(request.requestedAt)}`}{date(request.requestedCompletionAt)&&` · Due ${date(request.requestedCompletionAt)}`}{request.outcome==='CHANGES_REQUESTED'&&' · Changes requested'}</p>{children}</div>
 </li>;
}

function ClaimReview({request,reload,expertMode}){const navigate=useNavigate();const [error,setError]=useState(''),[busy,setBusy]=useState(false);return <><Button disabled={busy} onClick={async()=>{setBusy(true);try{await api.updateReviewRequest(request.id,{status:'accepted'});if(expertMode)navigate('/dashboard/expert/active-reviews');else reload();}catch(e){setError(e.message);}finally{setBusy(false);}}}>Accept assignment</Button>{error&&<p role="alert">{error}</p>}</>;}
export function RequestReview() {
 const {confirmShare,checklistDialog}=useShareChecklist();
 const {id}=useParams(),[params]=useSearchParams(),navigate=useNavigate();
 const [description,setDescription]=useState(''),[reviewerId,setExpert]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[needsVersion,setNeedsVersion]=useState(false);
 const load=useCallback(()=>Promise.all([api.versions(id),api.experts().then(rows=>rows.filter(expert=>expert.reviewerId&&expert.isAvailable)),api.draft(id),call(`/drafts/${id}/collaboration`)]),[id]);
 const {data,loading,error:loadError,reload}=useAsyncData(load);
 const [versions=[],experts=[],draft,connection]=data||[],versionNo=Number(params.get('version'));
 const version=versions.find(v=>v.versionNo===versionNo&&v.snapshotAvailable);
 const latestVersionNo=Math.max(...versions.map(v=>v.versionNo));
 const changed=needsVersion||draft?.status==='in_progress';
 const current=connection?.current,hasExpert=current&&['PENDING','ACTIVE','PAUSED'].includes(current.status);
 return <div>{checklistDialog}<PageHeader title="Request expert review" description="Share this saved agreement with a verified expert. Feedback is educational; consult a qualified advocate for legal advice."/>
 {!loading&&!loadError&&<CollaborationPanel draftId={id} onUpdated={reload}/>}
 {loading?<LoadingState/>:loadError?<ErrorState message={loadError} onRetry={reload}/>:!version?<p role="alert">Select an available saved version from Generated versions.</p>:changed?<section className="surface-card p-6" aria-label="Updated version needed"><h2 className="text-lg font-semibold">Create an updated version first</h2><p className="my-3 max-w-2xl text-sm leading-6">Your latest edits are saved in the working draft, but version {versionNo} still contains the earlier wording. Generate an updated version so the expert sees your changes.</p><Button as={Link} to={`/drafts/${id}/preview`}>Review changes &amp; create a new version</Button><p className="mt-3 text-xs opacity-75">Your saved versions are safe. No review request has been sent. After generating, open the new version and choose Request expert review.</p></section>:versionNo!==latestVersionNo?<section className="surface-card p-6"><h2 className="text-lg font-semibold">A newer version is available</h2><p className="my-3 text-sm">Request review of version {latestVersionNo} to include your latest saved changes.</p><Button as={Link} to={`/drafts/${id}/request-review?version=${latestVersionNo}`}>Use latest version</Button></section>:current&&!hasExpert?<p className="surface-card p-5 text-sm">Invite a replacement above before sending another review. Your saved agreement and previous feedback are preserved.</p>:<form onSubmit={event=>{event.preventDefault();confirmShare(async()=>{setBusy(true);setError('');try{const request=await api.createReviewRequest({draftId:id,versionNo,description,reviewerId:hasExpert?current.reviewerId:reviewerId||null});navigate(`/reviews/${request.id}`);}catch(failure){if(failure.code==='new_version_required')setNeedsVersion(true);else setError(failure.message);}finally{setBusy(false);}},'Send to expert');}}>
 <p>Saved version {versionNo}. Later edits will not be reviewed. Editing is paused while this request is active.</p><label>Reviewer{hasExpert?<p className="my-3 text-sm font-semibold">{current.expertName} · Your document expert</p>:<select aria-label="Reviewer" className={input} value={reviewerId} onChange={event=>setExpert(event.target.value)}><option value="">Any verified available expert</option>{experts.map(expert=><option key={expert.id} value={expert.reviewerId}>{expert.name}{expert.university?` · ${expert.university}`:''}</option>)}</select>}</label><label>What should the reviewer examine?<textarea className={input} required minLength={5} maxLength={3000} value={description} onChange={event=>setDescription(event.target.value)}/></label><p className="mb-3 text-sm">Submitting shares the saved agreement, including its personal details, saved AI findings and sources, with your assigned reviewer.</p><Button type="submit" disabled={busy||current?.status==='PAUSED'||current?.expertUnavailable}>Submit review request</Button>{error&&<p role="alert">{error}</p>}</form>}</div>;
}

export default function ReviewWorkspace() {
 const {user}=useAuth(),{hash}=useLocation(),{id}=useParams();
 const load=useCallback(()=>call(`/review-requests/${id}`),[id]);
 const {data:r,loading,error,reload}=useAsyncData(load);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[summary,setSummary]=useState(''),[outcome,setOutcome]=useState('CHANGES_REQUESTED');
 useEffect(()=>{const timer=setInterval(()=>{if(document.visibilityState==='visible')reload();},15000);return()=>clearInterval(timer);},[reload]);
 useEffect(()=>{if(r?.id&&hash)document.getElementById(hash.slice(1))?.scrollIntoView({block:'start'});},[r?.id,hash]);
 async function act(work) {setMessage('');setBusy(true);try{await work();await reload();}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 if(loading&&!r)return <LoadingState/>;
 if(error&&!r)return <ErrorState message={error} onRetry={reload}/>;
 if(!r)return null;
 const expertView=!r.isOwner&&user?.roles?.includes('EXPERT');
 const backPath=expertView?`/dashboard/expert/${r.status==='completed'?'completed-reviews':r.status==='accepted'?'active-reviews':'review-requests'}`:'/reviews';
 const backLabel=expertView?r.status==='completed'?'Back to completed reviews':r.status==='accepted'?'Back to active reviews':'Back to review requests':'All reviews';
 const findingCount=r.preReviews.reduce((total,result)=>total+result.findings.length,0);
 return <div>
  <PageHeader title={r.documentTitle} description={`Expert review · Saved version ${r.versionNo}`} actions={<div className="flex flex-wrap items-center gap-3"><StatusBadge status={r.status}/><Button as={Link} to={backPath} variant="outline" size="sm"><ArrowLeft size={14} aria-hidden="true" />{backLabel}</Button></div>}/>
  {r.collaboration&&<CollaborationPanel draftId={r.documentId} onUpdated={reload}/>}

  <section aria-label="Review details" className="mb-5 rounded-2xl border border-[#dfe5d7] bg-white dark:border-[#35432f] dark:bg-[#1b231c]">
   <dl className="flex flex-wrap gap-x-10 gap-y-4 px-5 py-4">
    {[['Client',r.clientName||'Client name unavailable',r.clientProfilePhotoUrl],['Expert',r.expertName||'Awaiting assignment',r.expertProfilePhotoUrl]].map(([role,name,photo])=><div key={role} className="flex min-w-0 items-center gap-3"><Avatar name={name} src={photo} className="h-9 w-9 rounded-xl text-[10px]"/><div className="min-w-0"><dt className="text-[10px] font-medium uppercase tracking-wider text-[#8b9681] dark:text-[#9ba990]">{role}</dt><dd className="mt-0.5 break-words text-sm font-medium text-[#4b5d41] dark:text-[#d8e3cf]">{name}</dd></div></div>)}
   </dl>
   <details className="group border-t border-[#e7ebe1] dark:border-[#35402f]">
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-5 py-3 text-xs text-[#829376] hover:bg-[#f7f9f3] dark:text-[#a7b79b] dark:hover:bg-[#243021] [&::-webkit-details-marker]:hidden"><Info size={14} aria-hidden="true"/><span className="mr-auto">Feedback applies to this saved version. Your agreement stays unchanged.</span><span className="font-medium">About this review</span><ChevronDown size={13} aria-hidden="true" className="transition-transform group-open:rotate-180"/></summary>
    <div className="border-t border-[#e7ebe1] px-5 py-4 dark:border-[#35402f]"><p className="max-w-2xl text-xs leading-6 text-[#7c8871] dark:text-[#aebda1]">Expert review feedback and suggested changes refer to this saved version. They do not publish template changes or replace professional legal advice. Suggestions never change the saved document.</p><dl className="mt-4"><dt className="text-[10px] font-medium uppercase tracking-wider opacity-55">Content hash</dt><dd className="mt-1 break-all font-mono text-[10px] leading-5 opacity-60">{r.contentHash}</dd></dl></div>
   </details>
  </section>

  {message&&<p role="alert" className="surface-card my-4 p-4 text-sm">{message}</p>}
  {r.review&&<section id="review-summary" className="my-5 scroll-mt-24 rounded-2xl border border-[#d5e1eb] bg-[#f5f9fc] p-5 dark:border-[#354c5f] dark:bg-[#192832]"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Expert feedback · Review summary</h2><span className="rounded-md bg-[#e4edf5] px-2 py-1 text-[10px] font-medium text-[#5f8099] dark:bg-[#2a4052] dark:text-[#b7d3e7]">{r.outcome==='CHANGES_REQUESTED'?'Changes requested':r.outcome==='REVIEWED'?'Review completed':'Saved feedback'}</span></div><p className="mb-2 text-xs text-[#6c8494] dark:text-[#9bb7c9]">From {r.expertName||'your assigned expert'}</p><p className="max-w-[72ch] whitespace-pre-wrap break-words text-sm leading-7 text-[#526d80] dark:text-[#c2d8e7]">{r.review.summary}</p></section>}

  <fieldset disabled={busy} className="min-w-0">
   {r.canRespond&&<div className="surface-card my-4 flex flex-wrap items-center justify-between gap-4 p-5"><p className="text-sm text-[#7b8970] dark:text-[#abbc9d]">Ready to review this saved agreement?</p><div className="flex gap-3"><Button onClick={()=>act(()=>api.updateReviewRequest(id,{status:'accepted'}))}>Accept assignment</Button><Button variant="outline" onClick={()=>act(()=>api.updateReviewRequest(id,{status:'rejected'}))}>Decline assignment</Button></div></div>}

   <ReviewClauses key={r.id} review={r}>{clause=><AnnotationForm busy={busy} onSave={body=>act(()=>call(`/review-requests/${id}/annotations`,{method:'POST',body:{clauseId:clause.id,...body}}))}/>}</ReviewClauses>

  {r.isOwner&&r.outcome==='CHANGES_REQUESTED'&&<div className="my-5 rounded-2xl border border-[#e5dcc5] bg-[#f7f3e8] p-5 text-xs leading-6 text-[#83724d] dark:border-[#514a31] dark:bg-[#302c1f] dark:text-[#cdbf99]"><p>Your expert requested changes. Discuss their feedback in the document chat, or update your working draft and create a new version.</p><Link to={`/drafts/${r.documentId}/documents`} className="app-link mt-2 inline-flex font-semibold">Update agreement</Link></div>}

   <details className="group my-6 rounded-2xl border border-[#dfe5d7] bg-white dark:border-[#35432f] dark:bg-[#1b231c]" open={r.canReview&&r.preReviews.length>0}>
    <summary className="flex cursor-pointer list-none items-center gap-3 p-4 sm:px-5 [&::-webkit-details-marker]:hidden"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#edf2e7] text-[#7a9368] dark:bg-[#2b3825] dark:text-[#aec69b]"><Sparkles size={16} aria-hidden="true"/></span><h2 className="flex-1 text-sm font-medium">Saved AI observations</h2><span className="text-[10px] opacity-60">{findingCount?`${findingCount} point${findingCount===1?'':'s'}`:'No saved checks'}</span><ChevronDown size={16} aria-hidden="true" className="shrink-0 opacity-60 transition-transform group-open:rotate-180"/></summary>
    <div className="border-t border-[#e7ebe1] px-5 pb-5 dark:border-[#35402f]"><p className="mt-4 text-xs leading-6 opacity-65">Automated observations generated by AI for this saved version.</p>{!r.preReviews.length&&<p className="mt-4 text-xs leading-6 opacity-65">No saved AI pre-review is available for this version. Human review can continue.</p>}{r.preReviews.map(p=><section key={p.runId} className="my-4"><PreReviewFindings result={p}/>{p.findings.map(f=><div key={f.id} className="my-3 rounded-xl border border-[#e3e8da] p-4 dark:border-[#3a4832]"><p className="text-xs">Feedback on {f.id}: {r.feedback.find(x=>x.aiRunId===p.runId&&x.findingId===f.id)?.decision||'No feedback'}</p>{r.canReview&&<FeedbackForm onSave={body=>act(()=>call(`/review-requests/${id}/feedback`,{method:'POST',body:{aiRunId:p.runId,findingId:f.id,...body}}))}/>}</div>)}</section>)}</div>
   </details>

   {r.isOwner&&r.status==='completed'&&r.outcome==='REVIEWED'&&<Button onClick={()=>act(async()=>{await call(`/drafts/${r.documentId}/finalize`,{method:'POST',body:{versionNo:r.versionNo}});setMessage('This saved version is finalized. This is not a signature or legal approval.');})}>Finalize reviewed version</Button>}
   {r.canReview&&<form className="surface-card my-6 max-w-3xl p-5 sm:p-6" onSubmit={e=>{e.preventDefault();act(()=>api.updateReviewRequest(id,{status:'completed',summary,outcome}));}}><h2 className="mb-4 text-sm font-semibold">Complete your review</h2><label className="text-xs font-medium">Summary<textarea className={input} rows={4} required minLength={5} maxLength={10000} value={summary} onChange={e=>setSummary(e.target.value)}/></label><label className="text-xs font-medium">Outcome<select aria-label="Review outcome" className={input} value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="CHANGES_REQUESTED">Changes requested</option><option value="REVIEWED">Review completed</option></select></label><Button type="submit" className="mt-2">Complete review</Button></form>}
  </fieldset>
  {error&&<p role="alert" className="text-sm">{error}</p>}
  <ReviewConversation review={r} reload={reload}/>
 </div>;
}

function AnnotationForm({onSave,busy}){const [type,setType]=useState('COMMENT'),[comment,setComment]=useState(''),[text,setText]=useState('');return <form onSubmit={e=>{e.preventDefault();onSave({annotationType:type,comment,...(type==='SUGGESTED_CHANGE'?{suggestedText:text}:{})});}}><label>Annotation type<select className={input} value={type} onChange={e=>setType(e.target.value)}>{['COMMENT','ISSUE','QUESTION','SUGGESTED_CHANGE'].map(t=><option key={t}>{t}</option>)}</select></label><label>Comment<textarea className={input} required maxLength={5000} value={comment} onChange={e=>setComment(e.target.value)}/></label>{type==='SUGGESTED_CHANGE'&&<label>Suggested wording (does not change the agreement)<textarea className={input} required maxLength={10000} value={text} onChange={e=>setText(e.target.value)}/></label>}<Button type="submit" disabled={busy} variant="outline">Save annotation</Button></form>;}
function FeedbackForm({onSave}){const [decision,setDecision]=useState('ACCEPTED'),[comment,setComment]=useState('');return <form onSubmit={e=>{e.preventDefault();onSave({decision,...(comment?{correctedData:comment}:{})});}}><label>Decision<select className={input} value={decision} onChange={e=>setDecision(e.target.value)}>{['ACCEPTED','REJECTED','PARTIALLY_CORRECT','EDITED'].map(t=><option key={t}>{t}</option>)}</select></label><label>Feedback / correction<textarea className={input} required={decision==='EDITED'} maxLength={5000} value={comment} onChange={e=>setComment(e.target.value)}/></label><p className="text-xs">Feedback is stored separately. It is not automatically used for training or legal knowledge.</p><Button type="submit" variant="outline">Save AI feedback</Button></form>;}
