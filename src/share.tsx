// Every way to pass Bob on: X, the picture, the link and the phone's share sheet.
import { useEffect, useMemo, useState } from 'react'
import { report } from './fingerprint'
import { UiIcon } from './icons'

export function ShareButtons({ label, text, link, image }: { label: string; text: string; link: string; image?: Blob }) {
  // made up front, so the buttons can act inside the click (Safari requires that for share and clipboard)
  const file = useMemo(() => image && new File([image], 'bob.png', { type: 'image/png' }), [image])
  const url = useMemo(() => image && URL.createObjectURL(image), [image])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const [done, setDone] = useState('')
  const tweet = `https://x.com/intent/tweet?${new URLSearchParams({ text, url: link })}`

  const copyImage = () => {
    report('copy_image')
    navigator.clipboard.write([new ClipboardItem({ 'image/png': file! })]).then(() => setDone('image'), () => setDone('failed'))
  }
  const copyLink = () => {
    report('copy_link')
    void navigator.clipboard.writeText(`${text} ${link}`).then(() => setDone('link'))
  }
  // the phone's own share sheet, with the picture when it can take one
  const share = () => {
    report('share')
    const files = file && navigator.canShare?.({ files: [file] }) ? [file] : undefined
    void navigator.share({ files, text, url: link }).catch(() => {})
  }

  return (
    <>
      <a className="share" href={tweet} onClick={() => report('share_x')} target="_blank" rel="noopener noreferrer">
        <UiIcon name="x" size={18} /> {label}
      </a>
      <div className="row">
        {file && typeof ClipboardItem !== 'undefined' && <button onClick={copyImage}><UiIcon name="image" />{done === 'image' ? 'Copied!' : done === 'failed' ? 'Failed' : 'Copy image'}</button>}
        <button onClick={copyLink}><UiIcon name="link" />{done === 'link' ? 'Copied!' : 'Copy link'}</button>
        {url && <a href={url} download="bob.png" onClick={() => report('download_image')}><UiIcon name="download" />Download</a>}
        {typeof navigator.share === 'function' && <button onClick={share}><UiIcon name="share" />Share</button>}
      </div>
    </>
  )
}
