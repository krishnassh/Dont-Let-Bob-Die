/** One home or office, however the address rotates: the whole IPv4 address, or the IPv6 /64. */
export function network(ip: string) {
  if (!ip.includes(':') || ip.includes('.')) return ip
  const [head, tail = ''] = ip.toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const all = ip.includes('::') ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left
  return all.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')
}
