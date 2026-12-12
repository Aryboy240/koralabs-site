import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One Markdown file per project: the homepage card + the /projects chapter.
const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: z.object({
    order: z.number(),
    name: z.string(),
    /** short id shown on the big planet, also the #anchor on /projects */
    slug: z.string(),
    label: z.string(),
    /** shown on the homepage stream */
    home: z.boolean().default(true),
    blurb: z.string(),
    proof: z.string(),
    stack: z.array(z.string()),
    /** short lowercase tag line for the homepage */
    tags: z.string(),
    accent: z.string().default('#78F0FC'),
    link: z.url().optional(),
    /** shown instead of a link for private projects */
    note: z.string().optional(),
    /** planet colours on /projects */
    palette: z.enum(['cyan', 'violet', 'magenta']).default('cyan'),
    /** /projects chapter copy */
    chapterLabel: z.string(),
    lead: z.string(),
    problem: z.string(),
    how: z.string(),
    highlights: z.array(z.string()),
    privateNote: z.string().optional(),
    /** public repos only: image in /public, or omit to show the placeholder caption */
    screenshot: z.object({ src: z.string(), alt: z.string() }).optional(),
    screenshotCaption: z.string().optional(),
  }),
});

// Page copy that Aryan edits by hand.
const pages = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/pages' }),
  schema: z.object({
    prompt: z.string(),
    titleA: z.string(),
    titleB: z.string(),
    /** subtitle under the h1 (typed in by the scramble) */
    subtitle: z.string(),
    projectsPrompt: z.string().optional(),
    projectsTitle: z.string().optional(),
    projectsIntro: z.string().optional(),
  }),
});

export const collections = { projects, pages };
