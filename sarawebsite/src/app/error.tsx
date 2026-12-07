'use client';

import { useEffect } from 'react';
import { Container } from '@/components/layout/primitives';
import { Button, ButtonLink } from '@/components/ui';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Container className="section-y text-center">
      <h1 className="text-2xl sm:text-3xl">Something went wrong</h1>
      <p className="mx-auto mt-3 max-w-md text-ink-soft">We are having trouble loading this page. Please try again in a moment.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <ButtonLink href="/" variant="outline">Go to Home</ButtonLink>
      </div>
    </Container>
  );
}
