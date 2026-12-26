import { getCountryName } from './i18n.js';
import { loadEmbeddedImage } from './images.js';
import { getInvoiceTemplate } from './invoice-templates.js';

/**
 * Describes how the invoices of a host look like: who issues them, the logo, the notes and the numbering.
 * Hosts can have a custom template (see `CUSTOM_HOST_INVOICE_TEMPLATES`), the other ones get a generic template
 * generated from their organization information.
 */
export type HostInvoiceTemplate = {
  /** Prepended to the legacy id of the transaction to build the invoice number */
  numberPrefix: string;
  issuer: {
    name: string;
    /** Address and contact information, one per line */
    lines: string[];
    website?: string;
    /** Displayed after the website (e.g. tax ID) */
    details?: string[];
  };
  /** Path, URL or data URL of a PNG/JPEG image */
  logo?: string;
  /** Displayed below the payment information */
  note?: string;
  /** Displayed at the very bottom, centered */
  footer?: string;
  accentColor: string;
};

/** The subset of the host fields used to generate a template */
export type InvoiceHost = {
  slug: string;
  name?: string | null;
  legalName?: string | null;
  imageUrl?: string | null;
  website?: string | null;
  settings?: unknown;
  location?: { address?: string | null; country?: string | null } | null;
};

const DEFAULT_ACCENT_COLOR = '#2C3135';

/** Custom templates, by host slug */
const CUSTOM_HOST_INVOICE_TEMPLATES: Record<string, HostInvoiceTemplate> = {
  opensource: {
    numberPrefix: 'OSC P',
    issuer: {
      name: 'Open Source Collective',
      lines: ['440 N Barranca Ave #3939', 'Covina, CA 91723 US', 'hello@oscollective.org'],
      website: 'https://www.oscollective.org',
      details: ['EIN: 82-2037583'],
    },
    logo: './public/static/images/hosts/opensource.jpg',
    note:
      'Thank you for your support! Open Source Collective is a publicly recognized tax-exempt organization under IRS ' +
      'Section 501(c)(6). As such, any contributions are not considered a charitable donation and are not ' +
      'deductible for U.S. federal income tax purposes.\nOur EIN is 82-2037583.',
    footer: 'THANKS FOR SUPPORTING OPEN SOURCE!',
    accentColor: '#351c75',
  },
};

export const hasCustomHostInvoiceTemplate = (hostSlug: string): boolean =>
  Object.hasOwn(CUSTOM_HOST_INVOICE_TEMPLATES, hostSlug);

/**
 * The API returns addresses "without country", but the free-text ones entered by users often include it.
 * Returns true if one of the lines (or comma-separated parts) is the country code or its name.
 */
export const addressIncludesCountry = (address: string | null | undefined, countryCode: string | null | undefined) => {
  if (!address || !countryCode) {
    return false;
  }

  const normalize = (value: string) => value.trim().replace(/\.$/, '').toLowerCase();
  const candidates = new Set([countryCode, getCountryName(countryCode)].filter(Boolean).map(v => normalize(v!)));
  return address.split(/[\n,،]/).some(part => candidates.has(normalize(part)));
};

/** Address lines (including the country, unless the address already has it) of a location */
export const getAddressLines = (location: InvoiceHost['location']): string[] => {
  const lines = (location?.address || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
  if (location?.country && !addressIncludesCountry(location.address, location.country)) {
    lines.push(getCountryName(location.country) || location.country);
  }
  return lines;
};

/**
 * Returns the template to use for the invoices of a host: the custom one if there is any, otherwise a generic template
 * generated from the host information. The generic template honors the host invoice template settings: `info` is used
 * as note and `embeddedImage` replaces the host logo (it is only used if it's a valid image).
 */
export const getHostInvoiceTemplate = async (
  host: InvoiceHost,
  invoiceTemplateName?: string | null,
): Promise<HostInvoiceTemplate> => {
  if (hasCustomHostInvoiceTemplate(host.slug)) {
    return CUSTOM_HOST_INVOICE_TEMPLATES[host.slug];
  }

  const settingsTemplate = getInvoiceTemplate(host.settings, invoiceTemplateName, host.slug);
  const embeddedImage = settingsTemplate?.embeddedImage
    ? await loadEmbeddedImage(settingsTemplate.embeddedImage)
    : null;
  return {
    numberPrefix: 'INV-',
    issuer: {
      name: host.legalName || host.name || host.slug,
      lines: getAddressLines(host.location),
      website: host.website || undefined,
    },
    logo: embeddedImage || host.imageUrl || undefined,
    note: settingsTemplate?.info,
    accentColor: DEFAULT_ACCENT_COLOR,
  };
};
