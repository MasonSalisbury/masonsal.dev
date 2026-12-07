// /posts/<slug>.md: the post as plain markdown, figures written out as tables (see src/agent-text.js).
import { posts } from '../../posts.js';
import { postMarkdown } from '../../agent-text.js';

export function getStaticPaths() {
  return posts.map(post => ({ params: { slug: post.slug }, props: { post } }));
}
export function GET({ props, site }) {
  return new Response(postMarkdown(props.post, site), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}