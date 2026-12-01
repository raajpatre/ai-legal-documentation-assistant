import Avatar from '../components/Avatar';
import {useCallback} from 'react';
import {GraduationCap, Info, ShieldCheck} from 'lucide-react';
import {experts} from '../api/consultations';
import useAsyncData from '../hooks/useAsyncData';
import PageHeader from '../components/PageHeader';
import Card from '../components/Card';
import {LoadingState,ErrorState,EmptyState} from '../components/StatePanel';

function ExpertCard({expert}) {
  const hasEducation = expert.degree || expert.university;

  return (
    <Card as="article" aria-labelledby={`expert-${expert.id}-name`} className="flex h-full flex-col p-5 transition-[border-color,box-shadow] duration-200 hover:border-[#becfba] hover:shadow-[0_8px_28px_-18px_rgba(38,62,41,0.3)] dark:hover:border-[#526b50] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={expert.name} src={expert.profilePhotoUrl} className="h-12 w-12 rounded-2xl border border-[#dce7d7] text-sm dark:border-[#40513c]" />
          <div className="min-w-0">
            <h2 id={`expert-${expert.id}-name`} className="break-words text-base font-semibold leading-snug text-[#2e3b30] dark:text-[#e3e9df]">{expert.name}</h2>
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#688265] dark:text-[#a5b99d]">
              <ShieldCheck size={13} aria-hidden="true" /> Verified expert
            </p>
          </div>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium ${expert.isAvailable ? 'bg-[#edf4e8] text-[#4a7244] dark:bg-[#2a3b28] dark:text-[#bad5af]' : 'bg-[#f1f0eb] text-[#7a7c72] dark:bg-[#30342c] dark:text-[#b4baad]'}`}>
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${expert.isAvailable ? 'bg-[#6f9864] dark:bg-[#9cc28b]' : 'bg-[#9b9e92]'}`} />
          {expert.isAvailable ? 'Available' : 'Unavailable'}
        </span>
      </div>

      <div className="mt-6">
        <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#899180] dark:text-[#95a18d]">Expertise</p>
        {expert.expertise.length ? (
          <ul aria-label="Areas of expertise" className="flex flex-wrap gap-2">
            {expert.expertise.map(area => <li key={area} className="max-w-full rounded-lg border border-[#e2e7dc] bg-[#f6f7f2] px-2.5 py-1.5 text-[11px] leading-4 text-[#596952] dark:border-[#384333] dark:bg-[#232d21] dark:text-[#bfccb6]">{area}</li>)}
          </ul>
        ) : <p className="text-xs text-[#858d7f] dark:text-[#a4af9d]">Expertise not listed</p>}
      </div>

      {hasEducation && (
        <div className="mt-auto pt-5">
          <div className="flex items-start gap-2.5 border-t border-[#e7ebe1] pt-4 dark:border-[#35402f]">
            <GraduationCap size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-[#8a9a81] dark:text-[#8fa582]" />
            <div className="min-w-0 text-xs leading-5">
              {expert.degree && <p className="font-medium text-[#5b6853] dark:text-[#c0ccb6]">{expert.degree}</p>}
              {expert.university && <p className="break-words text-[#8b9282] dark:text-[#9eac94]">{expert.university}</p>}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Experts() {
  const load = useCallback(() => experts(), []);
  const {data,loading,error,reload} = useAsyncData(load);

  return (
    <div>
      <PageHeader title="Experts" description="The same verified experts are available for document reviews and draft consultations." />
      {loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={reload} /> : !data?.length ? (
        <EmptyState title="No verified experts available" description="Experts will appear here after administrator verification." />
      ) : (
        <div className="grid items-stretch gap-4 md:grid-cols-2 xl:gap-5">
          {data.map(expert => <ExpertCard key={expert.id} expert={expert} />)}
        </div>
      )}
      <p className="mt-6 flex max-w-3xl items-start gap-2 text-xs leading-6 text-[#85907c] dark:text-[#a3b09a]">
        <Info size={15} aria-hidden="true" className="mt-1 shrink-0" />
        Choose an expert when asking a question from a draft, or when requesting a review of a saved version.
      </p>
    </div>
  );
}
