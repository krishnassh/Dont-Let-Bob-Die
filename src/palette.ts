export const PALETTE = {
  purple: { line: '#4F1FE8', top: '#E5DEFC', right: '#DCD2FA', left: '#CDBFF7' },
  blue: { line: '#6CC5EE', top: '#EAF7FD', right: '#D8F0FB', left: '#C4E7F8' },
  green: { line: '#6CCB78', top: '#E9F9EC', right: '#D6F3DD', left: '#C2ECCC' },
  yellow: { line: '#E8B84A', top: '#FDF6E1', right: '#FBEFCF', left: '#F6E3AE' },
  pink: { line: '#E0487F', top: '#F9E5ED', right: '#F5D3E0', left: '#EFC0D2' },
  orange: { line: '#F05A28', top: '#FDF0EB', right: '#FBE5DC', left: '#F7D3C4' },
  grey: { line: '#8A8A93', top: '#EEEEF1', right: '#DFDFE4', left: '#CFCFD6' },
}
export type Tone = (typeof PALETTE)['purple']
