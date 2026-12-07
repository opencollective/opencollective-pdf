import { addSignature, fillPDFFormFromValues, PDFFieldsDefinition } from '../pdf-lib-utils.js';
import { PDFDocument, PDFFont } from 'pdf-lib';
import { getFullName } from './utils.js';
import { isNil } from 'lodash-es';
import { NFFEStatus, W8BenETaxFormValues } from './frontend-types.js';
import { getCountryName } from '../i18n.js';
import dayjs from '../dayjs.js';

type USOwnerAddress = NonNullable<W8BenETaxFormValues['usOwners']>[number]['address'];

const formatUSOwnerAddress = (address: USOwnerAddress): string => {
  const { address1, address2, city, zone, postalCode } = address?.structured || {};
  return [address1, address2, city, zone, postalCode, getCountryName(address?.country)].filter(Boolean).join(', ');
};

export const W8BenEFieldsDefinition: PDFFieldsDefinition<W8BenETaxFormValues> = {
  businessName: 'topmostSubform[0].Page1[0].f1_1[0]',
  disregardedBusinessName: 'topmostSubform[0].Page1[0].f1_3[0]',
  businessCountryOfIncorporationOrOrganization: {
    formPath: 'topmostSubform[0].Page1[0].f1_2[0]',
    transform: getCountryName,
  },
  nffeStatus: {
    type: 'combo',
    values: {
      ActiveNFFE: 'topmostSubform[0].Page1[0].Col2[0].c1_3[13]',
      PassiveNFFE: 'topmostSubform[0].Page1[0].Col2[0].c1_3[14]',
      NonProfitOrganization: 'topmostSubform[0].Page1[0].Col2[0].c1_3[10]',
    },
  },
  chapter3Status: {
    type: 'combo',
    values: {
      Corporation: 'topmostSubform[0].Page1[0].c1_1[0]',
      Partnership: 'topmostSubform[0].Page1[0].c1_1[1]',
      SimpleTrust: 'topmostSubform[0].Page1[0].c1_1[2]',
      TaxExemptOrganization: 'topmostSubform[0].Page1[0].c1_1[3]',
      ComplexTrust: 'topmostSubform[0].Page1[0].c1_1[4]',
      ForeignGovernmentControlledEntity: 'topmostSubform[0].Page1[0].c1_1[5]',
      CentralBankOfIssue: 'topmostSubform[0].Page1[0].c1_1[6]',
      PrivateFoundation: 'topmostSubform[0].Page1[0].c1_1[7]',
      Estate: 'topmostSubform[0].Page1[0].c1_1[8]',
      ForeignGovernmentIntegralPart: 'topmostSubform[0].Page1[0].c1_1[9]',
      GrantorTrust: 'topmostSubform[0].Page1[0].c1_1[10]',
      DisregardedEntity: 'topmostSubform[0].Page1[0].c1_1[11]',
      InternationalOrganization: 'topmostSubform[0].Page1[0].c1_1[12]',
    },
  },
  isHybridEntity: {
    type: 'combo',
    transform: value => (isNil(value) ? null : value ? 'yes' : 'no'),
    values: {
      yes: 'topmostSubform[0].Page1[0].c1_2[0]',
      no: 'topmostSubform[0].Page1[0].c1_2[1]',
    },
  },
  certifyDerivesIncome: 'topmostSubform[0].Page2[0].c2_4[0]',
  typeOfLimitationOnBenefitsProvisions: {
    type: 'combo',
    values: {
      Government: 'topmostSubform[0].Page2[0].CheckboxesLine14b_ReadOrder[0].c2_5[0]',
      TaxExemptPensionTrustOrPensionFund: 'topmostSubform[0].Page2[0].CheckboxesLine14b_ReadOrder[0].c2_5[1]',
      OtherTaxExemptOrganization: 'topmostSubform[0].Page2[0].CheckboxesLine14b_ReadOrder[0].c2_5[2]',
      PubliclyTradedCorporation: 'topmostSubform[0].Page2[0].CheckboxesLine14b_ReadOrder[0].c2_5[3]',
      SubsidiaryOfAPubliclyTradedCorporation: 'topmostSubform[0].Page2[0].CheckboxesLine14b_ReadOrder[0].c2_5[4]',
      CompanyThatMeetsTheOwnershipAndBaseErosionTest: 'topmostSubform[0].Page2[0].c2_5[0]',
      CompanyThatMeetsTheDerivativeBenefitsTest: 'topmostSubform[0].Page2[0].c2_5[1]',
      CompanyWithAnItemOfIncomeThatMeetsActiveTradeOrBusinessTest: 'topmostSubform[0].Page2[0].c2_5[2]',
      FavorableDiscretionaryDeterminationByTheUSCompetentAuthorityReceived: 'topmostSubform[0].Page2[0].c2_5[3]',
      NoLOBArticleInTreaty: 'topmostSubform[0].Page2[0].c2_5[4]',
      Other: 'topmostSubform[0].Page2[0].c2_5[5]',
    },
  },
  certifyForeignCorporation: 'topmostSubform[0].Page2[0].c2_6[0]',
  typeOfLimitationOnBenefitsProvisionsOther: 'topmostSubform[0].Page2[0].f2_10[0]',
  certifyBeneficialOwnerCountry: 'topmostSubform[0].Page2[0].c2_3[0]',
  taxpayerIdentificationNumberUS: 'topmostSubform[0].Page2[0].f2_1[0]',
  taxpayerIdentificationNumberForeign: {
    formPath: 'topmostSubform[0].Page2[0].Line9b_ReadOrder[0].f2_3[0]',
    if: (value, values) => !values.ftinNotLegallyRequired,
  },
  ftinNotLegallyRequired: 'topmostSubform[0].Page2[0].c2_1[0]', // 9c: Check if FTIN not legally required
  claimsArticleAndParagraph: {
    formPath: 'topmostSubform[0].Page2[0].f2_11[0]',
    if: (value, values) => values.claimsSpecialRatesAndConditions,
  },
  claimsRate: {
    formPath: 'topmostSubform[0].Page2[0].f2_12[0]',
    if: (value, values) => values.claimsSpecialRatesAndConditions,
  },
  claimsIncomeType: {
    formPath: 'topmostSubform[0].Page2[0].f2_13[0]',
    if: (value, values) => values.claimsSpecialRatesAndConditions,
  },
  claimsExplanation: {
    type: 'split-text',
    if: (value, values) => values.claimsSpecialRatesAndConditions,
    fields: [
      { formPath: 'topmostSubform[0].Page2[0].f2_14[0]', maxLength: 18 },
      { formPath: 'topmostSubform[0].Page2[0].f2_15[0]', maxLength: 120 },
      { formPath: 'topmostSubform[0].Page2[0].f2_16[0]', maxLength: 120 },
    ],
  },
  businessAddress: {
    type: 'multi',
    fields: [
      {
        formPath: 'topmostSubform[0].Page1[0].f1_6[0]',
        transform: (value: W8BenETaxFormValues['businessAddress']) => getCountryName(value?.country),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f1_4[0]',
        transform: (value: W8BenETaxFormValues['businessAddress']) =>
          [value?.structured?.address1, value?.structured?.address2].filter(Boolean).join(', '),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f1_5[0]',
        transform: (value: W8BenETaxFormValues['businessAddress']) =>
          [value?.structured?.city, value?.structured?.zone, value?.structured?.postalCode].filter(Boolean).join(', '),
      },
      {
        formPath: 'topmostSubform[0].Page2[0].f2_9[0]',
        if: (value, values) => values.certifyBeneficialOwnerCountry,
        transform: (value: W8BenETaxFormValues['businessAddress']) => getCountryName(value?.country),
      },
    ],
  },
  businessMailingAddress: {
    type: 'multi',
    fields: [
      {
        formPath: 'topmostSubform[0].Page1[0].f1_9[0]',
        transform: (value: W8BenETaxFormValues['businessMailingAddress']) => getCountryName(value?.country),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f1_7[0]',
        transform: (value: W8BenETaxFormValues['businessMailingAddress']) =>
          [value?.structured?.address1, value?.structured?.address2].filter(Boolean).join(', '),
      },
      {
        formPath: 'topmostSubform[0].Page1[0].f1_8[0]',
        transform: (value: W8BenETaxFormValues['businessMailingAddress']) =>
          [value?.structured?.city, value?.structured?.zone, value?.structured?.postalCode].filter(Boolean).join(', '),
      },
    ],
  },
  reference: 'topmostSubform[0].Page2[0].f2_4[0]',
  giin: 'topmostSubform[0].Page2[0].Line9a_ReadOrder[0].f2_2[0]',
  // Part XXIX: one row (name, address, TIN) per substantial U.S. owner. The PDF table has 9 rows.
  usOwners: {
    type: 'multi',
    if: (value, values) => values.nffeStatus === NFFEStatus.PassiveNFFE && Array.isArray(value),
    fields: Array.from({ length: 9 }, (_, rowIdx) => {
      const getOwner = (value: unknown) => (value as W8BenETaxFormValues['usOwners'])?.[rowIdx];
      const getFieldPath = (column: number) =>
        `topmostSubform[0].Page8[0].Table_Part29[0].BodyRow${rowIdx + 1}[0].f8_${3 + rowIdx * 3 + column}[0]`;
      return [
        { formPath: getFieldPath(0), transform: (value: unknown) => getOwner(value)?.name },
        { formPath: getFieldPath(1), transform: (value: unknown) => formatUSOwnerAddress(getOwner(value)?.address) },
        { formPath: getFieldPath(2), transform: (value: unknown) => getOwner(value)?.tin },
      ];
    }).flat(),
  },
  certifyStatus: {
    type: 'multi',
    if: (hasCertified: boolean) => hasCertified,
    fields: [
      // [A-NFFE] I certify that the entity is a foreign (non-US) entity...
      {
        formPath: 'topmostSubform[0].Page7[0].c7_5[0]',
        if: (v, values: W8BenETaxFormValues) => values.nffeStatus === NFFEStatus.ActiveNFFE,
      },
      // [P-NFFE] I certify that the entity is a foreign entity...
      {
        formPath: 'topmostSubform[0].Page7[0].c7_6[0]',
        if: (v, values: W8BenETaxFormValues) => values.nffeStatus === NFFEStatus.PassiveNFFE,
      },
      // I certify that the entity is a nonprofit organization
      {
        formPath: 'topmostSubform[0].Page7[0].c7_2[0]',
        if: (v, values: W8BenETaxFormValues) => values.nffeStatus === NFFEStatus.NonProfitOrganization,
      },
    ],
  },
  // @ts-expect-error TODO: fix this
  entityHasNoUSOwners: 'topmostSubform[0].Page7[0].c7_7[0]',
  hasCapacityToSign: 'topmostSubform[0].Page8[0].c8_3[0]',
  signer: {
    formPath: 'topmostSubform[0].Page8[0].f8_31[0]',
    transform: getFullName,
  },
} as const;

export const fillW8BenETaxForm = async (
  pdfDoc: PDFDocument,
  values: W8BenETaxFormValues,
  font: PDFFont | undefined,
) => {
  const form = pdfDoc.getForm();
  const signerFullName = getFullName(values.signer);

  // Fill form
  fillPDFFormFromValues<W8BenETaxFormValues>(form, values, W8BenEFieldsDefinition, font);

  // Add date & signature
  form.getTextField('topmostSubform[0].Page8[0].f8_32[0]').setText(dayjs().format('MM/DD/YYYY'));
  if (values.isSigned) {
    const [signatureWidget] = form.getField('topmostSubform[0].Page8[0].f8_30[0]').acroField.getWidgets();
    const signaturePosition = signatureWidget.getRectangle();
    await addSignature(pdfDoc, signerFullName, {
      page: 7,
      x: signaturePosition.x,
      y: signaturePosition.y,
      fallbackFont: font,
    });
  }
};
