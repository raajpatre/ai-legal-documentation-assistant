import {useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Check,CheckCheck,ChevronRight,RefreshCw} from 'lucide-react';
import {useNotifications,notificationHref} from '../notifications/NotificationsContext';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import {LoadingState} from '../components/StatePanel';
import {formatDashboardDate} from '../utils/dashboardFormatters';

export default function Notifications() {
  const {items,unreadCount,loading,error,nextCursor,refresh,markRead,markAllRead,loadMore}=useNotifications();
  const [filter,setFilter]=useState('all'),[busy,setBusy]=useState(false);
  const navigate=useNavigate();
  const visible=items.filter(item=>filter==='all'||!item.read);

  async function open(item) {
    try{if(!item.read)await markRead(item.id);}catch{ /* Keep the related activity accessible if read-state saving fails. */ }
    const href=notificationHref(item);
    if(href)navigate(href);
  }

  return <div className="max-w-4xl">
    <PageHeader title="Notifications" description="Review updates and messages, all in one place." />

    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Notification filters" className="inline-flex gap-1 rounded-xl bg-[#edf1e7] p-1 dark:bg-[#232e21]">
        {[['all','All'],['unread','Unread']].map(([value,label])=><button key={value} type="button" aria-pressed={filter===value} aria-label={value==='unread'?`Unread (${unreadCount})`:label} onClick={()=>setFilter(value)} className={`inline-flex min-h-8 items-center gap-2 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] ${filter===value?'bg-white text-[#45653a] shadow-sm dark:bg-[#3b4c32] dark:text-[#d4e4c7]':'text-[#5f704f] hover:text-[#556c49] dark:text-[#98a88b] dark:hover:text-[#c1d4b0]'}`}>
          {label}{value==='unread'&&<span aria-hidden="true" className="rounded-md bg-[#e3eadb] px-1.5 py-0.5 text-[9px] tabular-nums text-[#566e46] dark:bg-[#2b3925] dark:text-[#abc196]">{unreadCount}</span>}
        </button>)}
      </nav>
      <div className="flex items-center gap-2">
        <button type="button" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-[#587348] transition-colors hover:bg-[#edf2e7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] disabled:opacity-40 dark:text-[#a8c093] dark:hover:bg-[#293624]" disabled={!unreadCount||busy} onClick={async()=>{setBusy(true);try{await markAllRead();}catch{}finally{setBusy(false);}}}>
          <CheckCheck size={14} aria-hidden="true" />Mark all as read
        </button>
        <button type="button" aria-label="Refresh" title="Refresh" disabled={loading} onClick={refresh} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6e825e] transition-colors hover:bg-[#edf2e7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] disabled:opacity-40 dark:text-[#a4b794] dark:hover:bg-[#293624]">
          <RefreshCw size={14} aria-hidden="true" className={loading?'animate-spin motion-reduce:animate-none':''} />
        </button>
      </div>
    </div>

    {error&&<p role="alert" className="mb-4 rounded-xl border border-[#e2d8c5] p-3 text-xs leading-5 text-[#8a7851] dark:border-[#514831] dark:text-[#cebd95]">{error} Use Refresh to try again.</p>}
    {loading&&!items.length?<LoadingState label="Loading notifications…"/>:!visible.length?(error?null:<div role="status" className="rounded-2xl border border-[#e1e7d9] bg-white px-5 py-12 text-center dark:border-[#35432f] dark:bg-[#1b231c]">
      <CheckCheck size={22} aria-hidden="true" className="mx-auto mb-3 text-[#9caf8e] dark:text-[#8fa57e]" />
      <h2 className="text-sm font-medium text-[#586d4b] dark:text-[#c4d5b6]">{filter==='unread'?(unreadCount?'Unread updates are in your history':'No unread notifications'):'You’re up to date'}</h2>
      <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[#929d86] dark:text-[#9ba98f]">{filter==='unread'&&unreadCount?'Load older notifications below to see earlier unread updates.':'New updates will appear here automatically.'}</p>
    </div>):<ul aria-label="Notification updates" className="overflow-hidden rounded-2xl border border-[#dfe5d7] bg-white dark:border-[#35432f] dark:bg-[#1b231c]">
      {visible.map(item=>{
        const destination=notificationHref(item),Element=destination?'button':'div';
        const titleId=`notification-title-${item.id}`;
        return <li key={item.id} data-testid={`notification-${item.id}`} className={`group flex items-center gap-3 border-b border-[#e8ece1] px-4 py-4 last:border-0 dark:border-[#34402e] sm:px-5 ${!item.read?'bg-[#f5f8ef] dark:bg-[#222e20]':''}`}>
          <span role="img" aria-label={item.read?'Read':'Unread'} className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.read?'bg-[#d7dfce] dark:bg-[#3e4d36]':'bg-[#7d9f68] dark:bg-[#9fc080]'}`} />
          <Element {...(destination?{type:'button','aria-label':'Open update','aria-describedby':titleId,onClick:()=>open(item)}:{})} className={`flex min-w-0 flex-1 items-center gap-3 rounded-md text-left ${destination?'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#779779]':''}`}>
            <span className="min-w-0 flex-1">
              <span id={titleId} className={`block text-[13px] leading-5 ${item.read?'font-medium text-[#6e7d61] dark:text-[#bdcbb0]':'font-semibold text-[#3d5632] dark:text-[#dfebd5]'}`}>{item.title}</span>
              {item.message&&<span title={item.message} className="mt-1 line-clamp-2 text-xs leading-5 text-[#68765b] dark:text-[#99a98c] sm:line-clamp-1">{item.message}</span>}
              <time dateTime={item.createdAt} className="mt-1.5 block text-[10px] text-[#6e785f] dark:text-[#839577]">{formatDashboardDate(item.createdAt,{relative:true})}</time>
            </span>
            {destination&&<ChevronRight size={16} aria-hidden="true" className="shrink-0 text-[#7b906b] transition-transform group-hover:translate-x-0.5 dark:text-[#819775]" />}
          </Element>
          {!item.read&&<button type="button" aria-label="Mark as read" title="Mark as read" onClick={()=>markRead(item.id).catch(()=>{})} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6e865c] transition-colors hover:bg-[#e7efdc] hover:text-[#62814f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#779779] dark:text-[#839b70] dark:hover:bg-[#35472b] dark:hover:text-[#c8dfb5]"><Check size={15} aria-hidden="true" /></button>}
        </li>;
      })}
    </ul>}
    {nextCursor&&<div className="mt-5"><Button variant="outline" size="sm" onClick={loadMore} disabled={loading}>{loading?'Loading…':'Load older notifications'}</Button></div>}
  </div>;
}
