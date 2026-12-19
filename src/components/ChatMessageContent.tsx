import type { Components } from 'react-markdown'
import { isValidElement } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { normalize_latex_for_remark_math } from '../utils/latex_normalize'
import 'katex/dist/katex.min.css'
import { StatPlot } from './StatPlot'

type ChatMessageContentProps = {
  content: string
  className?: string
}

const md_components: Components = {
  p: ({ children }) => <p className="mb-2.5 last:mb-0 text-[0.9375rem] leading-relaxed">{children}</p>,

  h1: ({ children }) => (
    <h1 className="text-lg font-bold text-gold mt-4 mb-2 first:mt-0 pb-1.5 border-b border-gold/25">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-base font-bold text-navy-50 mt-3.5 mb-2 first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-[0.95rem] font-bold text-gold mt-4 mb-2 first:mt-0 tracking-tight">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-sm font-semibold text-navy-100 mt-3 mb-1.5 first:mt-0">{children}</h4>
  ),
  h5: ({ children }) => (
    <h5 className="text-sm font-semibold text-navy-200 mt-2.5 mb-1 first:mt-0">{children}</h5>
  ),
  h6: ({ children }) => (
    <h6 className="text-xs font-semibold uppercase tracking-wide text-navy-400 mt-2.5 mb-1 first:mt-0">{children}</h6>
  ),

  strong: ({ children }) => <strong className="font-semibold text-navy-50">{children}</strong>,
  em: ({ children }) => <em className="italic text-navy-200">{children}</em>,

  ul: ({ children }) => <ul className="list-disc pl-5 my-2.5 space-y-1.5 marker:text-gold/80">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 my-2.5 space-y-1.5 marker:text-gold/80 marker:font-medium">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed pl-0.5">{children}</li>,

  blockquote: ({ children }) => (
    <blockquote className="border-l-[3px] border-gold/45 bg-navy-950/40 pl-3 py-1.5 my-2.5 rounded-r-md text-navy-200">
      {children}
    </blockquote>
  ),

  hr: () => <hr className="my-4 border-0 border-t border-navy-600/80" />,

  a: ({ href, children }) => (
    <a href={href} className="text-gold underline underline-offset-2 hover:text-gold-light" target="_blank" rel="noreferrer">
      {children}
    </a>
  ),

  table: ({ children }) => (
    <div className="overflow-x-auto my-3 -mx-1 rounded-lg border border-navy-600/80 bg-navy-950/30">
      <table className="min-w-full text-left text-[0.8125rem] border-collapse">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-navy-950/60 border-b border-navy-600">{children}</thead>,
  tbody: ({ children }) => <tbody className="divide-y divide-navy-700/80">{children}</tbody>,
  tr: ({ children }) => <tr>{children}</tr>,
  th: ({ children }) => (
    <th className="px-2.5 py-2 font-semibold text-navy-100 whitespace-nowrap">{children}</th>
  ),
  td: ({ children }) => <td className="px-2.5 py-1.5 text-navy-200 align-top">{children}</td>,

  pre: ({ children }) => isValidElement(children) && children.type === StatPlot
    ? children
    : <pre className="overflow-x-auto my-3 rounded-xl bg-navy-950 p-3 text-xs leading-relaxed border border-navy-600/60">{children}</pre>,

  code: ({ className, children, ...props }) => {
    const match = /language-(\w+)/.exec(className || '')
    if (match?.[1] === 'statplot') {
      try {
        const value = JSON.parse(String(children))
        if (value?.type === 'normal' && Number.isFinite(value.mean) && Number.isFinite(value.sd) && value.sd > 0) {
          return <StatPlot value={value} />
        }
      } catch { /* show invalid chart data as code */ }
    }
    const is_block = !!match
    if (is_block) {
      return (
        <code className={`block font-mono text-navy-100 ${className || ''}`} {...props}>
          {children}
        </code>
      )
    }
    return (
      <code className="rounded bg-navy-950/90 px-1.5 py-0.5 text-[0.8em] font-mono text-gold/95 border border-navy-600/50" {...props}>
        {children}
      </code>
    )
  },

  del: ({ children }) => <del className="line-through text-navy-500">{children}</del>,
}

/**
 * Rendert Markdown (GFM: tabellen, ~~strike~~, checklist) + LaTeX ($...$, $$...$$, \\(...\\)).
 */
export default function ChatMessageContent({ content, className = '' }: ChatMessageContentProps): JSX.Element {
  const normalized = normalize_latex_for_remark_math(content)
  return (
    <div
      className={`chat-md text-navy-100 [&_p+ul]:mt-1 [&_p+ol]:mt-1 [&_h3+p]:mt-1 [&_li>p]:mb-1 [&_li>p]:last:mb-0 ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: 'ignore', output: 'htmlAndMathml', errorColor: '#f0c040' }]]}
        components={md_components}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  )
}
