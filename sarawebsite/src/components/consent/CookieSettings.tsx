'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils/cn';
import { saveConsent } from '@/lib/consent';
import { ACCEPT_ALL, COOKIE_INFO, NECESSARY_ONLY, type ConsentChoice, type OptionalCategory } from '@/lib/consent-cookie';

type Tab = { id: 'privacy' | 'necessary' | OptionalCategory; name: string; text: string };

/** Keep in step with "Cookies" in the privacy policy (config/policies.ts). */
const TABS: Tab[] = [
  {
    id: 'privacy',
    name: 'Your Privacy',
    text: 'Cookies are small files that a website keeps in your browser. We use a few to run this website, and a few more only if you agree. Choose a category to read what it does and to switch it on or off. You can change your choice at any time with “Cookie Settings” at the bottom of every page.',
  },
  {
    id: 'necessary',
    name: 'Necessary Cookies',
    text: 'Needed for the website to work, so they are always on. They remember this cookie choice, keep you logged in to your Gold SIP account, protect our forms and hold the wishlist you save on this device.',
  },
  {
    id: 'performance',
    name: 'Performance Cookies',
    text: 'Help us see how many people visit and which pages they find useful, through Google Analytics. If this is off, we do not measure your visit.',
  },
  {
    id: 'targeting',
    name: 'Targeting Cookies',
    text: 'Would let us and our advertising partners show you jewellery that matches your interests on other websites. We do not use any at present. If we start, we will use them only if this is on.',
  },
  {
    id: 'functional',
    name: 'Functional Cookies',
    text: 'Switch on extras from other companies, such as the Google Maps of our showrooms. If this is off, you can still open each map yourself.',
  },
];
const isOptional = (id: Tab['id']): id is OptionalCategory => id !== 'privacy' && id !== 'necessary';

/** The window with a switch for each kind of cookie. */
export function CookieSettings({ initial, onClose }: { initial: ConsentChoice; onClose: () => void }) {
  const [choice, setChoice] = useState<ConsentChoice>({
    performance: initial.performance,
    targeting: initial.targeting,
    functional: initial.functional,
  });
  const save = (c: ConsentChoice) => {
    onClose();
    saveConsent(c);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <DialogTitle className="text-xl">Cookie Settings</DialogTitle>
            <DialogClose aria-label="Close cookie settings" className="rounded-full p-2 text-ink-soft hover:bg-tint hover:text-primary">
              <X className="h-5 w-5" aria-hidden />
            </DialogClose>
          </div>

          <Tabs
            defaultValue="privacy"
            orientation="vertical"
            className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-[14rem_1fr]"
          >
            <TabsList aria-label="Cookie categories" className="flex flex-col gap-px">
              {TABS.map(({ id, name }) => (
                <TabsTrigger key={id} value={id}>
                  {name}
                  {id !== 'privacy' && <OnOrOff on={isOptional(id) ? choice[id] : true} />}
                </TabsTrigger>
              ))}
            </TabsList>
            {TABS.map(({ id, name, text }) => (
              <TabsContent key={id} value={id} className="min-h-52 bg-surface p-5">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-lg">{name}</h3>
                  {id === 'necessary' && <span className="shrink-0 text-sm font-medium text-success">Always on</span>}
                  {isOptional(id) && (
                    <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm text-ink-soft">
                      <span aria-hidden>{choice[id] ? 'On' : 'Off'}</span>
                      <Switch aria-label={name} checked={choice[id]} onCheckedChange={(on) => setChoice((c) => ({ ...c, [id]: on }))} />
                    </label>
                  )}
                </div>
                <p className="mt-3 text-sm text-ink-soft">{text}</p>
                <Link href={COOKIE_INFO} onClick={onClose} className="mt-3 inline-block text-sm font-medium text-primary underline">
                  Privacy Policy
                </Link>
              </TabsContent>
            ))}
          </Tabs>

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button size="sm" variant="ghost" onClick={() => save(NECESSARY_ONLY)}>
              Reject Non-Essential
            </Button>
            <Button size="sm" variant="outline" onClick={() => save(choice)}>
              Save
            </Button>
            <Button size="sm" onClick={() => save(ACCEPT_ALL)}>
              Accept All
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function OnOrOff({ on }: { on: boolean }) {
  const Icon = on ? Check : X;
  return (
    <>
      <Icon className={cn('h-4 w-4 shrink-0', on ? 'text-success' : 'text-error')} aria-hidden />
      <span className="sr-only">{on ? 'On' : 'Off'}</span>
    </>
  );
}
