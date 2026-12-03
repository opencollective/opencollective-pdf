import dayjs from '../dayjs.js';
import { addSignature, fillPDFFormFromValues, PDFFieldsDefinition } from '../pdf-lib-utils.js';
import { PDFDocument, PDFFont } from 'pdf-lib';
import { getFullName } from './utils.js';
import { W8BenTaxFormValues } from './frontend-types.js';
import { getCountryName } from '../i18n.js';

export const W8BenFieldsDefinition: PDFFieldsDefinition<W8BenTaxFormValues> = {
  beneficialOwner: { formPath: 'topmostSubform[0].Page1[0].f_1[0]', transform: getFullName },
  countryOfCitizenship: { formPath: 'topmostSubform[0].Page1[0].f_2[0]', transform: getCountryName },
  residenceAddress: {
    type: 'multi',
    fields: [
      {
        formPath: 'topmostSubform[0].Page1[0].f_5[0]',
        transform: (value: W8BenTaxFormValues['residenceAddress']) => getCountryName(value?.country),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f_3[0]',
        transform: (value: W8BenTaxFormValues['residenceAddress']) =>
          [value?.structured?.address1, value?.structured?.address2].filter(Boolean).join(', '),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f_4[0]',
        transform: (value: W8BenTaxFormValues['residenceAddress']) =>
          [value?.structured?.city, value?.structured?.zone, value?.structured?.postalCode].filter(Boolean).join(', '),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f_13[0]',
        transform: (value: W8BenTaxFormValues['residenceAddress']) => getCountryName(value?.country),
        if: (value, values) => values.claimsSpecialRatesAndConditions && values.certifiesResidentCountry,
      },
    ],
  },
  mailingAddress: {
    type: 'multi',
    fields: [
      {
        formPath: 'topmostSubform[0].Page1[0].f_8[0]',
        transform: (value: W8BenTaxFormValues['mailingAddress']) => getCountryName(value?.country),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f_6[0]',
        transform: (value: W8BenTaxFormValues['mailingAddress']) =>
          [value?.structured?.address1, value?.structured?.address2].filter(Boolean).join(', '),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f_7[0]',
        transform: (value: W8BenTaxFormValues['mailingAddress']) =>
          [value?.structured?.city, value?.structured?.zone, value?.structured?.postalCode].filter(Boolean).join(', '),
      },
    ],
  },
  dateOfBirth: {
    formPath: 'topmostSubform[0].Page1[0].f_12[0]',
    transform: (value: string) => (value ? dayjs(value).format('MM/DD/YYYY') : ''),
  },
  taxpayerIdentificationNumberForeign: {
    formPath: 'topmostSubform[0].Page1[0].f_10[0]',
    if: (value, values) => !values.ftinNotLegallyRequired,
  },
  ftinNotLegallyRequired: 'topmostSubform[0].Page1[0].c1_01[0]', // 6b: Check if FTIN not legally required
  taxpayerIdentificationNumberUS: {
    formPath: 'topmostSubform[0].Page1[0].f_9[0]',
    transform: (value: string | undefined) => (value ? value.replaceAll('-', '') : ''),
  },
  claimsArticleAndParagraph: {
    formPath: 'topmostSubform[0].Page1[0].f_14[0]',
    if: (value, values) => values.hasTaxTreatySpecialRatesAndConditions && values.claimsSpecialRatesAndConditions,
  },
  claimsRate: {
    formPath: 'topmostSubform[0].Page1[0].f_15[0]',
    if: (value, values) => values.hasTaxTreatySpecialRatesAndConditions && values.claimsSpecialRatesAndConditions,
  },
  claimsIncomeType: {
    formPath: 'topmostSubform[0].Page1[0].f_16[0]',
    if: (value, values) => values.hasTaxTreatySpecialRatesAndConditions && values.claimsSpecialRatesAndConditions,
  },
  claimsExplanation: {
    type: 'split-text',
    if: (value, values) => values.hasTaxTreatySpecialRatesAndConditions && values.claimsSpecialRatesAndConditions,
    fields: [
      { formPath: 'topmostSubform[0].Page1[0].f_17[0]', maxLength: 11 },
      { formPath: 'topmostSubform[0].Page1[0].f_18[0]', maxLength: 120 },
    ],
  },
  signer: {
    type: 'multi',
    if: (value, values) => values.isSignerTheBeneficialOwner || values.signerCapacity,
    fields: [
      'topmostSubform[0].Page1[0].c1_02[0]',
      {
        formPath: 'topmostSubform[0].Page1[0].f_21[0]',
        transform: (value: W8BenTaxFormValues['signer'], values) =>
          values.isSignerTheBeneficialOwner ? getFullName(values.beneficialOwner) : getFullName(value),
      },
    ],
  },
};

export const fillW8BenTaxForm = async (pdfDoc: PDFDocument, values: W8BenTaxFormValues, font: PDFFont | undefined) => {
  const form = pdfDoc.getForm();
  const signerFullName = getFullName(values.signer);

  fillPDFFormFromValues<W8BenTaxFormValues>(form, values, W8BenFieldsDefinition, font);

  // Add date & signature
  form.getTextField('topmostSubform[0].Page1[0].Date[0]').setText(dayjs().format('MM/DD/YYYY'));
  if (values.isSigned) {
    const [signatureWidget] = form.getField('topmostSubform[0].Page1[0].f_20[0]').acroField.getWidgets();
    const signaturePosition = signatureWidget.getRectangle();
    await addSignature(pdfDoc, signerFullName, {
      page: 0,
      x: signaturePosition.x,
      y: signaturePosition.y,
      fallbackFont: font,
    });
  }
};
