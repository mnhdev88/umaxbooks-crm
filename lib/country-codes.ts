/**
 * Country calling codes for the phone inputs. `dial` is digits only (no "+").
 * Where several countries share a code, the first one listed is the default
 * that a stored number like "+1 …" or "+44 …" resolves to (US, GB, RU, …).
 */
export interface CountryCode { iso: string; name: string; dial: string }

export const DEFAULT_COUNTRY = 'US'

export const COUNTRY_CODES: CountryCode[] = [
  { iso: 'US', name: 'United States', dial: '1' },
  { iso: 'CA', name: 'Canada', dial: '1' },
  { iso: 'GB', name: 'United Kingdom', dial: '44' },
  { iso: 'RU', name: 'Russia', dial: '7' },
  { iso: 'AF', name: 'Afghanistan', dial: '93' },
  { iso: 'AX', name: 'Åland Islands', dial: '358' },
  { iso: 'AL', name: 'Albania', dial: '355' },
  { iso: 'DZ', name: 'Algeria', dial: '213' },
  { iso: 'AS', name: 'American Samoa', dial: '1684' },
  { iso: 'AD', name: 'Andorra', dial: '376' },
  { iso: 'AO', name: 'Angola', dial: '244' },
  { iso: 'AI', name: 'Anguilla', dial: '1264' },
  { iso: 'AG', name: 'Antigua and Barbuda', dial: '1268' },
  { iso: 'AR', name: 'Argentina', dial: '54' },
  { iso: 'AM', name: 'Armenia', dial: '374' },
  { iso: 'AW', name: 'Aruba', dial: '297' },
  { iso: 'AU', name: 'Australia', dial: '61' },
  { iso: 'AT', name: 'Austria', dial: '43' },
  { iso: 'AZ', name: 'Azerbaijan', dial: '994' },
  { iso: 'BS', name: 'Bahamas', dial: '1242' },
  { iso: 'BH', name: 'Bahrain', dial: '973' },
  { iso: 'BD', name: 'Bangladesh', dial: '880' },
  { iso: 'BB', name: 'Barbados', dial: '1246' },
  { iso: 'BY', name: 'Belarus', dial: '375' },
  { iso: 'BE', name: 'Belgium', dial: '32' },
  { iso: 'BZ', name: 'Belize', dial: '501' },
  { iso: 'BJ', name: 'Benin', dial: '229' },
  { iso: 'BM', name: 'Bermuda', dial: '1441' },
  { iso: 'BT', name: 'Bhutan', dial: '975' },
  { iso: 'BO', name: 'Bolivia', dial: '591' },
  { iso: 'BQ', name: 'Caribbean Netherlands', dial: '599' },
  { iso: 'BA', name: 'Bosnia and Herzegovina', dial: '387' },
  { iso: 'BW', name: 'Botswana', dial: '267' },
  { iso: 'BR', name: 'Brazil', dial: '55' },
  { iso: 'IO', name: 'British Indian Ocean Territory', dial: '246' },
  { iso: 'VG', name: 'British Virgin Islands', dial: '1284' },
  { iso: 'BN', name: 'Brunei', dial: '673' },
  { iso: 'BG', name: 'Bulgaria', dial: '359' },
  { iso: 'BF', name: 'Burkina Faso', dial: '226' },
  { iso: 'BI', name: 'Burundi', dial: '257' },
  { iso: 'KH', name: 'Cambodia', dial: '855' },
  { iso: 'CM', name: 'Cameroon', dial: '237' },
  { iso: 'CV', name: 'Cape Verde', dial: '238' },
  { iso: 'KY', name: 'Cayman Islands', dial: '1345' },
  { iso: 'CF', name: 'Central African Republic', dial: '236' },
  { iso: 'TD', name: 'Chad', dial: '235' },
  { iso: 'CL', name: 'Chile', dial: '56' },
  { iso: 'CN', name: 'China', dial: '86' },
  { iso: 'CX', name: 'Christmas Island', dial: '61' },
  { iso: 'CC', name: 'Cocos (Keeling) Islands', dial: '61' },
  { iso: 'CO', name: 'Colombia', dial: '57' },
  { iso: 'KM', name: 'Comoros', dial: '269' },
  { iso: 'CG', name: 'Congo', dial: '242' },
  { iso: 'CD', name: 'Congo (DRC)', dial: '243' },
  { iso: 'CK', name: 'Cook Islands', dial: '682' },
  { iso: 'CR', name: 'Costa Rica', dial: '506' },
  { iso: 'CI', name: "Côte d'Ivoire", dial: '225' },
  { iso: 'HR', name: 'Croatia', dial: '385' },
  { iso: 'CU', name: 'Cuba', dial: '53' },
  { iso: 'CW', name: 'Curaçao', dial: '599' },
  { iso: 'CY', name: 'Cyprus', dial: '357' },
  { iso: 'CZ', name: 'Czechia', dial: '420' },
  { iso: 'DK', name: 'Denmark', dial: '45' },
  { iso: 'DJ', name: 'Djibouti', dial: '253' },
  { iso: 'DM', name: 'Dominica', dial: '1767' },
  { iso: 'DO', name: 'Dominican Republic', dial: '1809' },
  { iso: 'EC', name: 'Ecuador', dial: '593' },
  { iso: 'EG', name: 'Egypt', dial: '20' },
  { iso: 'SV', name: 'El Salvador', dial: '503' },
  { iso: 'GQ', name: 'Equatorial Guinea', dial: '240' },
  { iso: 'ER', name: 'Eritrea', dial: '291' },
  { iso: 'EE', name: 'Estonia', dial: '372' },
  { iso: 'SZ', name: 'Eswatini', dial: '268' },
  { iso: 'ET', name: 'Ethiopia', dial: '251' },
  { iso: 'FK', name: 'Falkland Islands', dial: '500' },
  { iso: 'FO', name: 'Faroe Islands', dial: '298' },
  { iso: 'FJ', name: 'Fiji', dial: '679' },
  { iso: 'FI', name: 'Finland', dial: '358' },
  { iso: 'FR', name: 'France', dial: '33' },
  { iso: 'GF', name: 'French Guiana', dial: '594' },
  { iso: 'PF', name: 'French Polynesia', dial: '689' },
  { iso: 'GA', name: 'Gabon', dial: '241' },
  { iso: 'GM', name: 'Gambia', dial: '220' },
  { iso: 'GE', name: 'Georgia', dial: '995' },
  { iso: 'DE', name: 'Germany', dial: '49' },
  { iso: 'GH', name: 'Ghana', dial: '233' },
  { iso: 'GI', name: 'Gibraltar', dial: '350' },
  { iso: 'GR', name: 'Greece', dial: '30' },
  { iso: 'GL', name: 'Greenland', dial: '299' },
  { iso: 'GD', name: 'Grenada', dial: '1473' },
  { iso: 'GP', name: 'Guadeloupe', dial: '590' },
  { iso: 'GU', name: 'Guam', dial: '1671' },
  { iso: 'GT', name: 'Guatemala', dial: '502' },
  { iso: 'GG', name: 'Guernsey', dial: '44' },
  { iso: 'GN', name: 'Guinea', dial: '224' },
  { iso: 'GW', name: 'Guinea-Bissau', dial: '245' },
  { iso: 'GY', name: 'Guyana', dial: '592' },
  { iso: 'HT', name: 'Haiti', dial: '509' },
  { iso: 'HN', name: 'Honduras', dial: '504' },
  { iso: 'HK', name: 'Hong Kong', dial: '852' },
  { iso: 'HU', name: 'Hungary', dial: '36' },
  { iso: 'IS', name: 'Iceland', dial: '354' },
  { iso: 'IN', name: 'India', dial: '91' },
  { iso: 'ID', name: 'Indonesia', dial: '62' },
  { iso: 'IR', name: 'Iran', dial: '98' },
  { iso: 'IQ', name: 'Iraq', dial: '964' },
  { iso: 'IE', name: 'Ireland', dial: '353' },
  { iso: 'IM', name: 'Isle of Man', dial: '44' },
  { iso: 'IL', name: 'Israel', dial: '972' },
  { iso: 'IT', name: 'Italy', dial: '39' },
  { iso: 'JM', name: 'Jamaica', dial: '1876' },
  { iso: 'JP', name: 'Japan', dial: '81' },
  { iso: 'JE', name: 'Jersey', dial: '44' },
  { iso: 'JO', name: 'Jordan', dial: '962' },
  { iso: 'KZ', name: 'Kazakhstan', dial: '7' },
  { iso: 'KE', name: 'Kenya', dial: '254' },
  { iso: 'KI', name: 'Kiribati', dial: '686' },
  { iso: 'XK', name: 'Kosovo', dial: '383' },
  { iso: 'KW', name: 'Kuwait', dial: '965' },
  { iso: 'KG', name: 'Kyrgyzstan', dial: '996' },
  { iso: 'LA', name: 'Laos', dial: '856' },
  { iso: 'LV', name: 'Latvia', dial: '371' },
  { iso: 'LB', name: 'Lebanon', dial: '961' },
  { iso: 'LS', name: 'Lesotho', dial: '266' },
  { iso: 'LR', name: 'Liberia', dial: '231' },
  { iso: 'LY', name: 'Libya', dial: '218' },
  { iso: 'LI', name: 'Liechtenstein', dial: '423' },
  { iso: 'LT', name: 'Lithuania', dial: '370' },
  { iso: 'LU', name: 'Luxembourg', dial: '352' },
  { iso: 'MO', name: 'Macau', dial: '853' },
  { iso: 'MG', name: 'Madagascar', dial: '261' },
  { iso: 'MW', name: 'Malawi', dial: '265' },
  { iso: 'MY', name: 'Malaysia', dial: '60' },
  { iso: 'MV', name: 'Maldives', dial: '960' },
  { iso: 'ML', name: 'Mali', dial: '223' },
  { iso: 'MT', name: 'Malta', dial: '356' },
  { iso: 'MH', name: 'Marshall Islands', dial: '692' },
  { iso: 'MQ', name: 'Martinique', dial: '596' },
  { iso: 'MR', name: 'Mauritania', dial: '222' },
  { iso: 'MU', name: 'Mauritius', dial: '230' },
  { iso: 'YT', name: 'Mayotte', dial: '262' },
  { iso: 'MX', name: 'Mexico', dial: '52' },
  { iso: 'FM', name: 'Micronesia', dial: '691' },
  { iso: 'MD', name: 'Moldova', dial: '373' },
  { iso: 'MC', name: 'Monaco', dial: '377' },
  { iso: 'MN', name: 'Mongolia', dial: '976' },
  { iso: 'ME', name: 'Montenegro', dial: '382' },
  { iso: 'MS', name: 'Montserrat', dial: '1664' },
  { iso: 'MA', name: 'Morocco', dial: '212' },
  { iso: 'MZ', name: 'Mozambique', dial: '258' },
  { iso: 'MM', name: 'Myanmar', dial: '95' },
  { iso: 'NA', name: 'Namibia', dial: '264' },
  { iso: 'NR', name: 'Nauru', dial: '674' },
  { iso: 'NP', name: 'Nepal', dial: '977' },
  { iso: 'NL', name: 'Netherlands', dial: '31' },
  { iso: 'NC', name: 'New Caledonia', dial: '687' },
  { iso: 'NZ', name: 'New Zealand', dial: '64' },
  { iso: 'NI', name: 'Nicaragua', dial: '505' },
  { iso: 'NE', name: 'Niger', dial: '227' },
  { iso: 'NG', name: 'Nigeria', dial: '234' },
  { iso: 'NU', name: 'Niue', dial: '683' },
  { iso: 'NF', name: 'Norfolk Island', dial: '672' },
  { iso: 'KP', name: 'North Korea', dial: '850' },
  { iso: 'MK', name: 'North Macedonia', dial: '389' },
  { iso: 'MP', name: 'Northern Mariana Islands', dial: '1670' },
  { iso: 'NO', name: 'Norway', dial: '47' },
  { iso: 'OM', name: 'Oman', dial: '968' },
  { iso: 'PK', name: 'Pakistan', dial: '92' },
  { iso: 'PW', name: 'Palau', dial: '680' },
  { iso: 'PS', name: 'Palestine', dial: '970' },
  { iso: 'PA', name: 'Panama', dial: '507' },
  { iso: 'PG', name: 'Papua New Guinea', dial: '675' },
  { iso: 'PY', name: 'Paraguay', dial: '595' },
  { iso: 'PE', name: 'Peru', dial: '51' },
  { iso: 'PH', name: 'Philippines', dial: '63' },
  { iso: 'PL', name: 'Poland', dial: '48' },
  { iso: 'PT', name: 'Portugal', dial: '351' },
  { iso: 'PR', name: 'Puerto Rico', dial: '1787' },
  { iso: 'QA', name: 'Qatar', dial: '974' },
  { iso: 'RE', name: 'Réunion', dial: '262' },
  { iso: 'RO', name: 'Romania', dial: '40' },
  { iso: 'RW', name: 'Rwanda', dial: '250' },
  { iso: 'BL', name: 'Saint Barthélemy', dial: '590' },
  { iso: 'SH', name: 'Saint Helena', dial: '290' },
  { iso: 'KN', name: 'Saint Kitts and Nevis', dial: '1869' },
  { iso: 'LC', name: 'Saint Lucia', dial: '1758' },
  { iso: 'MF', name: 'Saint Martin', dial: '590' },
  { iso: 'PM', name: 'Saint Pierre and Miquelon', dial: '508' },
  { iso: 'VC', name: 'Saint Vincent and the Grenadines', dial: '1784' },
  { iso: 'WS', name: 'Samoa', dial: '685' },
  { iso: 'SM', name: 'San Marino', dial: '378' },
  { iso: 'ST', name: 'São Tomé and Príncipe', dial: '239' },
  { iso: 'SA', name: 'Saudi Arabia', dial: '966' },
  { iso: 'SN', name: 'Senegal', dial: '221' },
  { iso: 'RS', name: 'Serbia', dial: '381' },
  { iso: 'SC', name: 'Seychelles', dial: '248' },
  { iso: 'SL', name: 'Sierra Leone', dial: '232' },
  { iso: 'SG', name: 'Singapore', dial: '65' },
  { iso: 'SX', name: 'Sint Maarten', dial: '1721' },
  { iso: 'SK', name: 'Slovakia', dial: '421' },
  { iso: 'SI', name: 'Slovenia', dial: '386' },
  { iso: 'SB', name: 'Solomon Islands', dial: '677' },
  { iso: 'SO', name: 'Somalia', dial: '252' },
  { iso: 'ZA', name: 'South Africa', dial: '27' },
  { iso: 'KR', name: 'South Korea', dial: '82' },
  { iso: 'SS', name: 'South Sudan', dial: '211' },
  { iso: 'ES', name: 'Spain', dial: '34' },
  { iso: 'LK', name: 'Sri Lanka', dial: '94' },
  { iso: 'SD', name: 'Sudan', dial: '249' },
  { iso: 'SR', name: 'Suriname', dial: '597' },
  { iso: 'SJ', name: 'Svalbard and Jan Mayen', dial: '47' },
  { iso: 'SE', name: 'Sweden', dial: '46' },
  { iso: 'CH', name: 'Switzerland', dial: '41' },
  { iso: 'SY', name: 'Syria', dial: '963' },
  { iso: 'TW', name: 'Taiwan', dial: '886' },
  { iso: 'TJ', name: 'Tajikistan', dial: '992' },
  { iso: 'TZ', name: 'Tanzania', dial: '255' },
  { iso: 'TH', name: 'Thailand', dial: '66' },
  { iso: 'TL', name: 'Timor-Leste', dial: '670' },
  { iso: 'TG', name: 'Togo', dial: '228' },
  { iso: 'TK', name: 'Tokelau', dial: '690' },
  { iso: 'TO', name: 'Tonga', dial: '676' },
  { iso: 'TT', name: 'Trinidad and Tobago', dial: '1868' },
  { iso: 'TN', name: 'Tunisia', dial: '216' },
  { iso: 'TR', name: 'Turkey', dial: '90' },
  { iso: 'TM', name: 'Turkmenistan', dial: '993' },
  { iso: 'TC', name: 'Turks and Caicos Islands', dial: '1649' },
  { iso: 'TV', name: 'Tuvalu', dial: '688' },
  { iso: 'VI', name: 'U.S. Virgin Islands', dial: '1340' },
  { iso: 'UG', name: 'Uganda', dial: '256' },
  { iso: 'UA', name: 'Ukraine', dial: '380' },
  { iso: 'AE', name: 'United Arab Emirates', dial: '971' },
  { iso: 'UY', name: 'Uruguay', dial: '598' },
  { iso: 'UZ', name: 'Uzbekistan', dial: '998' },
  { iso: 'VU', name: 'Vanuatu', dial: '678' },
  { iso: 'VA', name: 'Vatican City', dial: '379' },
  { iso: 'VE', name: 'Venezuela', dial: '58' },
  { iso: 'VN', name: 'Vietnam', dial: '84' },
  { iso: 'WF', name: 'Wallis and Futuna', dial: '681' },
  { iso: 'EH', name: 'Western Sahara', dial: '212' },
  { iso: 'YE', name: 'Yemen', dial: '967' },
  { iso: 'ZM', name: 'Zambia', dial: '260' },
  { iso: 'ZW', name: 'Zimbabwe', dial: '263' },
]

/** US first, then every other country A–Z, for the picker. */
export const COUNTRY_OPTIONS: CountryCode[] = [
  COUNTRY_CODES[0],
  ...COUNTRY_CODES.slice(1).sort((a, b) => a.name.localeCompare(b.name)),
]

export function countryByIso(iso: string): CountryCode {
  return COUNTRY_CODES.find(c => c.iso === iso) || COUNTRY_CODES[0]
}

/**
 * Split a stored phone value into country + national part.
 * "+44 20 7946 0000" → GB / "20 7946 0000". A value without a leading "+" (older
 * leads) keeps `preferIso` (default US) and is shown unchanged.
 * Longest matching code wins (+1 242 → Bahamas); on a tie, `preferIso` if it
 * matches, else the first country listed for that code.
 */
export function parsePhone(value: string, preferIso: string = DEFAULT_COUNTRY): { iso: string; national: string } {
  const v = (value || '').trim()
  if (!v.startsWith('+')) return { iso: preferIso, national: v }
  const digits = v.replace(/\D/g, '')
  let best: CountryCode | null = null
  for (const c of COUNTRY_CODES) {
    if (!digits.startsWith(c.dial)) continue
    if (!best || c.dial.length > best.dial.length) best = c
    else if (c.dial.length === best.dial.length && c.iso === preferIso) best = c
  }
  if (!best) return { iso: preferIso, national: v.slice(1).trim() }
  // Drop the code's digits (and any separators between them) from the front.
  let rest = v.slice(1)
  let need = best.dial.length
  let i = 0
  while (i < rest.length && need > 0) { if (/\d/.test(rest[i])) need--; i++ }
  rest = rest.slice(i).replace(/^[\s\-.()]+/, '')
  return { iso: best.iso, national: rest }
}

/**
 * Comparison key for duplicate checks — mirrors SQL public.phone_key() (migration 118):
 * digits only, a leading US "1" dropped from 11 digits. "" when there are no digits.
 */
export function phoneKey(value: string | null | undefined): string {
  const d = (value || '').replace(/\D/g, '')
  return d.length === 11 && d.startsWith('1') ? d.slice(1) : d
}

/** Country + national part → stored value ("+1 555 000 0000"); empty number → "". */
export function joinPhone(iso: string, national: string): string {
  const n = national.trim()
  return n ? `+${countryByIso(iso).dial} ${n}` : ''
}
