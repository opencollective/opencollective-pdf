import React from 'react';
import { Document, Image, Link, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { FormattedMessage } from 'react-intl';

import dayjs from '../../lib/dayjs.js';
import { formatCurrency } from '../../lib/currency.js';
import { FontFamily, withArabicFallback } from '../../lib/pdf.js';
import type { HostInvoiceTemplate } from '../../lib/host-invoice-templates.js';

export type HostInvoiceData = {
  number: string;
  /** Payment intent date: used as invoice date and due date, as invoices are due on receipt */
  date: string;
  /** Date the funds were effectively received */
  paymentDate: string;
  currency: string;
  description: string;
  amountInCents: number;
  billTo: {
    name: string;
    /** Address lines, including the country */
    lines: string[];
    taxId?: string | null;
  };
  contact?: string | null;
};

const regular = withArabicFallback(FontFamily.InterRegular);
const bold = withArabicFallback(FontFamily.InterBold);

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 10,
    color: '#000000',
    fontFamily: regular,
    lineHeight: 1.5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 18,
    borderBottomWidth: 0.75,
    borderBottomColor: '#000000',
  },
  issuer: { flex: 1, paddingRight: 16 },
  issuerName: { fontFamily: bold, fontSize: 14, marginBottom: 6 },
  link: { color: '#1155cc', textDecoration: 'underline' },
  logo: { width: 200, height: 80, objectFit: 'contain', objectPosition: 'right top' },
  details: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  billTo: { flex: 1, paddingRight: 24 },
  meta: { width: 200 },
  metaRow: { flexDirection: 'row', marginBottom: 1 },
  metaLabel: { width: 90, fontFamily: bold },
  metaValue: { flex: 1, color: '#1d1f25' },
  label: { fontFamily: bold },
  tableHeader: {
    flexDirection: 'row',
    marginTop: 36,
    paddingBottom: 4,
    borderBottomWidth: 0.75,
    borderBottomColor: '#000000',
    fontFamily: bold,
  },
  tableRow: { flexDirection: 'row', paddingTop: 6 },
  itemColumn: { flex: 1, paddingRight: 12 },
  quantityColumn: { width: 70, textAlign: 'right' },
  totalColumn: { width: 90, textAlign: 'right' },
  totals: { alignSelf: 'flex-end', width: 220, marginTop: 24 },
  totalsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  note: { marginTop: 36 },
  footer: { marginTop: 30, textAlign: 'center' },
});

const formatDate = (date: string) => dayjs.utc(date).format('MMM D, YYYY');

const MetaRow = ({ label, value }: { label: React.ReactNode; value: React.ReactNode }) => (
  <View style={styles.metaRow}>
    <Text style={styles.metaLabel}>{label}</Text>
    <Text style={styles.metaValue}>{value}</Text>
  </View>
);

const InvoicePage = ({ template, invoice }: { template: HostInvoiceTemplate; invoice: HostInvoiceData }) => {
  const { issuer } = template;
  const accent = { color: template.accentColor };
  const total = formatCurrency(invoice.amountInCents, invoice.currency);

  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.header}>
        <View style={styles.issuer}>
          <Text style={styles.issuerName}>{issuer.name}</Text>
          {issuer.lines.map((line, i) => (
            <Text key={i}>{line}</Text>
          ))}
          {issuer.website && (
            <Link src={issuer.website} style={styles.link}>
              {issuer.website}
            </Link>
          )}
          {issuer.details?.map((line, i) => (
            <Text key={i}>{line}</Text>
          ))}
        </View>
        {template.logo && <Image src={template.logo} style={styles.logo} />}
      </View>

      <View style={styles.details}>
        <View style={styles.billTo}>
          <Text style={styles.label}>
            <FormattedMessage defaultMessage="BILL TO" id="n425er" />
          </Text>
          <Text>{invoice.billTo.name}</Text>
          {invoice.billTo.lines.map((line, i) => (
            <Text key={i}>{line}</Text>
          ))}
          {invoice.billTo.taxId && <Text>{invoice.billTo.taxId}</Text>}
        </View>
        <View style={styles.meta}>
          <MetaRow label={<FormattedMessage defaultMessage="INVOICE #" id="B+8kib" />} value={invoice.number} />
          <MetaRow label={<FormattedMessage defaultMessage="DATE" id="FHdLKp" />} value={formatDate(invoice.date)} />
          <MetaRow
            label={<FormattedMessage defaultMessage="TERMS" id="2T/pvr" />}
            value={<FormattedMessage defaultMessage="Due on Receipt" id="pdIUiR" />}
          />
          <MetaRow
            label={<FormattedMessage defaultMessage="DUE DATE" id="947U7N" />}
            value={formatDate(invoice.date)}
          />
          {invoice.contact && (
            <MetaRow label={<FormattedMessage defaultMessage="CONTACT" id="n5pCwD" />} value={invoice.contact} />
          )}
        </View>
      </View>

      <View style={[styles.tableHeader, accent]}>
        <Text style={styles.itemColumn}>
          <FormattedMessage defaultMessage="ITEM" id="3gvlwe" />
        </Text>
        <Text style={styles.quantityColumn}>
          <FormattedMessage defaultMessage="QUANTITY" id="9JFntE" />
        </Text>
        <Text style={styles.totalColumn}>
          <FormattedMessage defaultMessage="TOTAL" id="XY/5wo" />
        </Text>
      </View>
      <View style={styles.tableRow}>
        <Text style={styles.itemColumn}>{invoice.description}</Text>
        <Text style={styles.quantityColumn}>1</Text>
        <Text style={styles.totalColumn}>{total}</Text>
      </View>

      <View style={styles.totals}>
        <View style={styles.totalsRow}>
          <Text style={styles.label}>
            <FormattedMessage defaultMessage="PAYMENT" id="sc4Oda" />
          </Text>
          <Text>{total}</Text>
        </View>
        <View style={styles.totalsRow}>
          <Text style={styles.label}>
            <FormattedMessage defaultMessage="PAYMENT DATE" id="sf7H5k" />
          </Text>
          <Text>{formatDate(invoice.paymentDate)}</Text>
        </View>
        <View style={styles.totalsRow}>
          <Text style={styles.label}>
            <FormattedMessage defaultMessage="BALANCE DUE" id="fpaUbg" />
          </Text>
          <Text>{formatCurrency(0, invoice.currency)}</Text>
        </View>
      </View>

      {template.note && <Text style={styles.note}>{template.note}</Text>}
      {template.footer && <Text style={styles.footer}>{template.footer}</Text>}
    </Page>
  );
};

const HostInvoice = ({ template, invoice }: { template: HostInvoiceTemplate; invoice: HostInvoiceData }) => (
  <Document title={`Invoice ${invoice.number}`}>
    <InvoicePage template={template} invoice={invoice} />
  </Document>
);

export default HostInvoice;
