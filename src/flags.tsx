// SVG flags: emoji flags do not show on Windows. Each file loads only when it is on screen.
const urls = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', { query: '?url&no-inline', import: 'default', eager: true }) as Record<string, string>
import { countryName } from './country'

export { countryName }


export const flagUrl = (code: string) => urls[`/node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`]

export const Flag = ({ code }: { code: string }) => {
  const src = flagUrl(code)
  return src ? <img className="flag" src={src} alt="" width={20} height={15} loading="lazy" /> : null
}
