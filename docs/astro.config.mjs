// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
  site: 'https://jtpio.github.io',
  base: '/xtralab',
  integrations: [
    starlight({
      title: 'xtralab',
      description: 'Agent-ready JupyterLab with opinionated extras.',
      logo: {
        src: './src/assets/logo.svg'
      },
      favicon: '/favicon.svg',
      head: [
        {
          tag: 'meta',
          attrs: {
            property: 'og:image',
            content: 'https://jtpio.github.io/xtralab/social-card.png'
          }
        },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image:alt',
            content:
              'The xtralab flask logo next to the tagline: Agent-ready JupyterLab with opinionated extras.'
          }
        }
      ],
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/jtpio/xtralab'
        }
      ],
      editLink: {
        baseUrl: 'https://github.com/jtpio/xtralab/edit/main/docs/'
      },
      customCss: ['./src/styles/custom.css'],
      sidebar: [
        {
          label: 'Start here',
          items: [
            { label: 'Installation', slug: 'installation' },
            { label: 'Getting started', slug: 'getting-started' },
            { label: 'Desktop app', slug: 'desktop' },
            { label: 'JupyterLite', slug: 'jupyterlite' }
          ]
        },
        {
          label: 'Features',
          items: [
            { label: 'Agent launcher', slug: 'features/launcher' },
            { label: 'Git diffs', slug: 'features/git-diffs' },
            { label: 'File browser', slug: 'features/file-browser' },
            { label: 'Ask an agent', slug: 'features/ask-agent' },
            { label: 'Omnibox', slug: 'features/omnibox' },
            { label: 'Terminals', slug: 'features/terminals' },
            { label: 'Defaults and themes', slug: 'features/defaults' }
          ]
        },
        {
          label: 'Agents',
          items: [
            { label: 'Connect agents with MCP', slug: 'agents/mcp' },
            { label: 'Agent skills', slug: 'agents/skills' }
          ]
        },
        {
          label: 'Customize',
          items: [
            { label: 'Launcher entries', slug: 'customize/launcher' },
            { label: 'Language servers', slug: 'customize/language-servers' },
            { label: 'Separate extensions', slug: 'customize/extensions' }
          ]
        }
      ]
    })
  ]
});
