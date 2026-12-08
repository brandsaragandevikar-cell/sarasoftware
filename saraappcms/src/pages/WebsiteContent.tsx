import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { ResourceManager } from './website/ResourceManager';
import { SettingsPanel } from './website/SettingsPanel';
import { InquiriesInbox } from './website/InquiriesInbox';
import { RESOURCES, WEBSITE_CONTENT_ROLES, WEBSITE_INQUIRY_ROLES } from './website/websiteConfig';
import { WEBSITE_ORIGIN } from './website/websiteApi';

/** CMS > Website: everything shown on the public website that is not a product. */
export default function WebsiteContent() {
  const role = useAuthStore((s) => s.user?.role) ?? 'VIEWER';
  const canEdit = WEBSITE_CONTENT_ROLES.includes(role);
  const canSeeInquiries = WEBSITE_INQUIRY_ROLES.includes(role);

  const tabs = [
    ...(canSeeInquiries ? [{ key: 'inquiries', label: 'Inquiries' }] : []),
    ...(canEdit ? RESOURCES.map((r) => ({ key: r.key, label: r.label })) : []),
    ...(canEdit ? [{ key: 'settings', label: 'Settings' }] : []),
  ];
  const [tab, setTab] = useState(tabs[0]?.key ?? '');
  const resource = RESOURCES.find((r) => r.key === tab);

  return (
    <div className="mx-auto max-w-6xl pb-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="mb-2 text-[20px] font-semibold text-white">Website</h2>
          <p className="text-gray-400">Manage the public website: banners, top bar, offers, pages, blog, gallery and customer inquiries.</p>
        </div>
        <a href={WEBSITE_ORIGIN} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#1a1a1a] px-4 py-2 text-white transition hover:bg-[#2a2a2a]">
          <ExternalLink className="h-4 w-4" /> Open website
        </a>
      </div>

      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-white/5">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-[14px] transition ${tab === t.key ? 'border-indigo-500 text-white' : 'border-transparent text-gray-400 hover:text-white'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'inquiries' && <InquiriesInbox />}
      {tab === 'settings' && <SettingsPanel />}
      {resource && <ResourceManager key={resource.key} def={resource} />}
      {tabs.length === 0 && <p className="text-gray-500">You do not have access to website content.</p>}
    </div>
  );
}
