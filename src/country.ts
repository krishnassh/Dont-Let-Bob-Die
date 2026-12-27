const names = new Intl.DisplayNames(['en'], { type: 'region' })

export const countryName = (code: string) => (code === 'XX' ? 'Somewhere' : (names.of(code) ?? code))
