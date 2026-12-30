import { useSearchParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { ResourceManager } from './website/ResourceManager';
import { SettingsPanel } from './website/SettingsPanel';
import { GoldRateTablePanel } from './website/GoldRateTablePanel';
import { InquiriesInbox } from './website/InquiriesInbox';
import { BlogList } from './website/blog/BlogList';
import { RESOURCES, WEBSITE_CONTENT_ROLES, WEBSITE_INQUIRY_ROLES } from './website/websiteConfig';
import { WEBSITE_ORIGIN } from './website/websiteApi';

/** CMS > Website: everything shown on the public website that is not a product. */
export default function WebsiteContent() {
  const role = useAuthStore((s) => s.user?.role) ?? 'VIEWER';
  const canEdit = WEBSITE_CONTENT_ROLES.includes(role);
  const canSeeInquiries = WEBSITE_INQUIRY_ROLES.includes(role);

  const tabs = [
    ...(canSeeInquiries ? [{ key: 'inquiries', label: 'Inquiries' }] : []),
    // Blog stands before Gallery and has its own list and article page
    ...(canEdit ? RESOURCES.flatMap((r) => [...(r.key === 'gallery' ? [{ key: 'blog', label: 'Blog' }] : []), { key: r.key, label: r.label }]) : []),
    ...(canEdit ? [{ key: 'gold-rate-table', label: 'Gold Rate Table' }] : []),
    ...(canEdit ? [{ key: 'settings', label: 'Settings' }] : []),
  ];
  // In the address, so that Back, a reload and the article page lead to the same tab
  const [params, setParams] = useSearchParams();
  const tab = (tabs.find((t) => t.key === params.get('tab')) ?? tabs[0])?.key ?? '';
  const resource = RESOURCES.find((r) => r.key === tab);

  return (
    <div className="pb-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="mb-2 text-[20px] font-semibold text-heading">Website</h2>
          <p className="text-ink-400">Manage the public website: banners, top bar, offers, pages, blog, gallery and customer inquiries.</p>
        </div>
        <a href={WEBSITE_ORIGIN} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-fg/10 bg-surface-2 px-4 py-2 text-heading transition hover:bg-surface-3">
          <ExternalLink className="h-4 w-4" /> Open website
        </a>
      </div>

      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-fg/5">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setParams({ tab: t.key }, { replace: true })}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-[14px] transition ${tab === t.key ? 'border-info-500 text-heading' : 'border-transparent text-ink-400 hover:text-heading'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'inquiries' && <InquiriesInbox />}
      {tab === 'gold-rate-table' && <GoldRateTablePanel />}
      {tab === 'settings' && <SettingsPanel />}
      {tab === 'blog' && <BlogList />}
      {resource && <ResourceManager key={resource.key} def={resource} />}
      {tabs.length === 0 && <p className="text-ink-500">You do not have access to website content.</p>}
    </div>
  );
}
