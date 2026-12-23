'use client';

import { StoryHero } from '@/components/fable/StoryHero';
import { SectionStyles, Manifesto, AgentDeck, Process, FinalCTA } from '@/components/fable/Sections';
import { FAQSection } from '@/components/FAQSection';
import { DemosSection } from '@/components/DemosSection';

export default function HomePage() {
  return (
    <div>
      <SectionStyles />

      {/* Story hero: night paper storm to dawn drive, scroll-driven (720vh) */}
      <StoryHero />

      {/* What we are: word-by-word statement + three proof points */}
      <Manifesto />

      {/* Six agents as a 3D card deck, sticky scroll */}
      <AgentDeck />

      <DemosSection />
      <FAQSection />

      {/* Rollout: learning mode, review mode, running on its own */}
      <Process />

      {/* Closing call to action over struck-through admin words */}
      <FinalCTA />
    </div>
  );
}
