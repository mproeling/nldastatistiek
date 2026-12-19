export default function SiteFooter(): JSX.Element {
  return (
    <footer className="border-t border-navy-800 shrink-0">
      <div className="max-w-7xl mx-auto px-4 py-3 text-center">
        <p className="text-xs text-navy-600">
          Platform gemaakt door{' '}
          <a
            href="https://nl.linkedin.com/in/roy-sprenkels"
            target="_blank"
            rel="noopener noreferrer"
            className="text-navy-500 hover:text-navy-400 underline-offset-2 hover:underline transition-colors"
          >
            Roy Sprenkels
          </a>
        </p>
      </div>
    </footer>
  )
}
