import Link from "next/link";
const ICONS = {
  groupes: <path d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm0 2c-2.7 0-6 1.3-6 4v2h12v-2c0-2.7-3.3-4-6-4Zm8 0c-.4 0-.8 0-1.2.1 1.4 1 2.2 2.4 2.2 3.9v2h6v-2c0-2.7-3.3-4-7-4Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />,
  membres: <><circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></>,
  couverture: <path d="M5 20V10m7 10V4m7 16v-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  acces: <><rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" strokeWidth="1.6" /></>,
};
export default function BottomNav({ tabs, current, hrefFor }) {
  return (
    <nav className="bottomnav" aria-label="Sections">
      <div className="bn-inner">
        {tabs.map(([k, label]) => (
          <Link key={k} href={hrefFor(k)} aria-current={k === current ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{ICONS[k]}</svg>
            <span>{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
