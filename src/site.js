// Site-wide facts in one place. The home page and /llms.txt both read the title and about text from here.
export const site = {
  name: 'mason/log',
  author: 'Mason Salisbury',
  // Never shown on a page: it is the home page's line in search results, link previews, llms.txt and the feed.
  // Taken from Mason's own about text.
  description: 'Mason Salisbury’s blog: current projects, past retrospectives, and thought pieces.',
  title: 'Projects, Thoughts, and Vibes',
  role: 'senior software engineer · Phoenix, AZ',
  about: [
    'I build harnesses and AI reporting platforms at Kion. I love getting small models to do big work. Thinking about the future of software, AI, and robotics.',
    'For some reason I decided to finally make a website almost a decade into my career, you’ll find my current projects, past retrospectives, and thought pieces here. Probably. Eventually.',
  ],
  links: [
    { label: 'GitHub', handle: 'MasonSalisbury', href: 'https://github.com/MasonSalisbury' },
    { label: 'Bluesky', handle: '@masonsal', href: 'https://bsky.app/profile/masonsal.bsky.social' },
    { label: 'X', handle: '@masonsalisbury2', href: 'https://x.com/masonsalisbury2' },
    { label: 'LinkedIn', handle: 'masonsalisbury', href: 'https://www.linkedin.com/in/masonsalisbury' },
  ],
};
