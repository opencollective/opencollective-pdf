import { describe, expect, test } from 'vitest';
import express from 'express';
import request from 'supertest';
import { PDFDocument, PDFForm } from 'pdf-lib';
import appRouter from '../../server/index.js';
import { W8BenFieldsDefinition } from '../../server/lib/tax-forms/w8-ben.js';

const encodeValues = (values: Record<string, unknown>) => Buffer.from(JSON.stringify(values)).toString('base64');

const fetchPDFForm = async (app: express.Express, formType: string, values: Record<string, unknown>) => {
  const response = await request(app)
    .get(`/tax-forms/${formType}.pdf?values=${encodeURIComponent(encodeValues(values))}`)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', chunk => chunks.push(Buffer.from(chunk)));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
  expect(response.status).toBe(200);
  const pdfDoc = await PDFDocument.load(response.body as Buffer);
  return pdfDoc.getForm();
};

describe('Tax forms', () => {
  const app = express();
  app.use('/', appRouter);

  describe('request validation', () => {
    test('returns 400 when formType query param is repeated', async () => {
      const response = await request(app).get('/tax-forms/W9.pdf?formType=W9&formType=W9&values=e30=');
      expect(response.status).toBe(400);
      expect(response.text).toBe('Invalid form type');
    });

    test('returns 400 when formType query param is repeated (OPTIONS)', async () => {
      const response = await request(app).options('/tax-forms/W9.pdf?formType=W9&formType=W8_BEN');
      expect(response.status).toBe(400);
      expect(response.text).toBe('Invalid form type');
    });

    test('returns 400 for missing values with a valid form type', async () => {
      const response = await request(app).get('/tax-forms/W9.pdf');
      expect(response.status).toBe(400);
      expect(response.text).toBe('Missing values');
    });
  });

  describe('W8_BEN', () => {
    test('generates a PDF when the optional US taxpayer identification number is missing', async () => {
      const values = {
        beneficialOwner: { firstName: 'John', lastName: 'Doe' },
        countryOfCitizenship: 'FR',
        residenceAddress: { country: 'FR', structured: { address1: '1 Rue de Paris', city: 'Paris' } },
        dateOfBirth: '1990-01-01',
        taxpayerIdentificationNumberForeign: '123456789',
        signer: { firstName: 'John', lastName: 'Doe' },
        isSignerTheBeneficialOwner: true,
      };

      const response = await request(app).get(`/tax-forms/W8_BEN.pdf?values=${encodeValues(values)}`);
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('application/pdf');
    });

    describe('foreign tax identifying number (lines 6a/6b)', () => {
      const values = {
        beneficialOwner: { firstName: 'John', lastName: 'Doe' },
        countryOfCitizenship: 'FR',
        residenceAddress: { country: 'FR', structured: { address1: '1 Rue de Paris', city: 'Paris' } },
        dateOfBirth: '1990-01-01',
        signer: { firstName: 'John', lastName: 'Doe' },
        isSignerTheBeneficialOwner: true,
      };

      test('fills the FTIN and leaves 6b unchecked', async () => {
        const form = await fetchPDFForm(app, 'W8_BEN', {
          ...values,
          taxpayerIdentificationNumberForeign: '123456789',
          ftinNotLegallyRequired: false,
        });
        expect(form.getTextField('topmostSubform[0].Page1[0].f_10[0]').getText()).toBe('123456789');
        expect(form.getCheckBox('topmostSubform[0].Page1[0].c1_01[0]').isChecked()).toBe(false);
      });

      test('renders forms stored before 6b was supported (no ftinNotLegallyRequired value)', async () => {
        const form = await fetchPDFForm(app, 'W8_BEN', { ...values, taxpayerIdentificationNumberForeign: '123456789' });
        expect(form.getTextField('topmostSubform[0].Page1[0].f_10[0]').getText()).toBe('123456789');
        expect(form.getCheckBox('topmostSubform[0].Page1[0].c1_01[0]').isChecked()).toBe(false);
      });

      test('checks 6b when the FTIN is not legally required', async () => {
        const form = await fetchPDFForm(app, 'W8_BEN', {
          ...values,
          taxpayerIdentificationNumberForeign: 'should not be rendered',
          ftinNotLegallyRequired: true,
        });
        expect(form.getTextField('topmostSubform[0].Page1[0].f_10[0]').getText() ?? '').toBe('');
        expect(form.getCheckBox('topmostSubform[0].Page1[0].c1_01[0]').isChecked()).toBe(true);
      });
    });

    test('strips dashes from the US taxpayer identification number', () => {
      const field = W8BenFieldsDefinition.taxpayerIdentificationNumberUS as unknown as {
        transform: (value: string | undefined) => string;
      };
      expect(field.transform('123-45-6789')).toBe('123456789');
      expect(field.transform(undefined)).toBe('');
    });
  });

  describe('W8_BEN_E', () => {
    const values = {
      businessName: 'Acme',
      businessCountryOfIncorporationOrOrganization: 'FR',
      businessAddress: { country: 'FR', structured: { address1: '1 Rue de Paris', city: 'Paris' } },
      chapter3Status: 'Corporation',
      nffeStatus: 'ActiveNFFE',
      signer: { firstName: 'John', lastName: 'Doe' },
    };

    test('fills the FTIN and leaves 9c unchecked', async () => {
      const form = await fetchPDFForm(app, 'W8_BEN_E', {
        ...values,
        taxpayerIdentificationNumberForeign: '123456789',
        ftinNotLegallyRequired: false,
      });
      expect(form.getTextField('topmostSubform[0].Page2[0].Line9b_ReadOrder[0].f2_3[0]').getText()).toBe('123456789');
      expect(form.getCheckBox('topmostSubform[0].Page2[0].c2_1[0]').isChecked()).toBe(false);
    });

    test('checks 9c when the FTIN is not legally required', async () => {
      const form = await fetchPDFForm(app, 'W8_BEN_E', {
        ...values,
        taxpayerIdentificationNumberForeign: 'should not be rendered',
        ftinNotLegallyRequired: true,
      });
      expect(form.getTextField('topmostSubform[0].Page2[0].Line9b_ReadOrder[0].f2_3[0]').getText() ?? '').toBe('');
      expect(form.getCheckBox('topmostSubform[0].Page2[0].c2_1[0]').isChecked()).toBe(true);
    });

    // Mirrors the values sent by the frontend form, which defaults `usOwners` to an empty array
    const getW8BenEValues = (overrides: Record<string, unknown> = {}) => ({
      signer: { firstName: 'John', middleName: '', lastName: 'Doe' },
      isSigner: true,
      hasConfirmedTOS: true,
      businessName: 'Acme L.P.',
      businessCountryOfIncorporationOrOrganization: 'GR',
      businessAddress: {
        country: 'GR',
        structured: { address1: '1 Odos Athinas', city: 'Athens', postalCode: '10551' },
      },
      businessMailingAddress: null,
      disregardedBusinessName: '',
      chapter3Status: 'Partnership',
      hasCapacityToSign: true,
      certifyStatus: true,
      taxpayerIdentificationNumberForeign: '123456789',
      ftinNotLegallyRequired: false,
      taxpayerIdentificationNumberUS: '',
      giin: '',
      reference: '',
      isHybridEntity: false,
      claimsSpecialRatesAndConditions: false,
      nffeStatus: 'ActiveNFFE',
      certifyDerivesIncome: null,
      typeOfLimitationOnBenefitsProvisions: null,
      typeOfLimitationOnBenefitsProvisionsOther: null,
      certifyBeneficialOwnerCountry: null,
      certifyForeignCorporation: null,
      claimsArticleAndParagraph: null,
      claimsRate: null,
      claimsIncomeType: null,
      claimsExplanation: null,
      usOwners: [],
      ...overrides,
    });

    const getPart29Row = (form: PDFForm, row: number) => {
      const firstField = 3 + (row - 1) * 3;
      return [0, 1, 2].map(column =>
        form
          .getTextField(`topmostSubform[0].Page8[0].Table_Part29[0].BodyRow${row}[0].f8_${firstField + column}[0]`)
          .getText(),
      );
    };

    test('generates a PDF with the default empty list of US owners', async () => {
      const form = await fetchPDFForm(app, 'W8_BEN_E', getW8BenEValues());
      expect(getPart29Row(form, 1)).toEqual([undefined, undefined, undefined]);
    });

    test('fills one Part XXIX row per substantial US owner', async () => {
      const form = await fetchPDFForm(
        app,
        'W8_BEN_E',
        getW8BenEValues({
          nffeStatus: 'PassiveNFFE',
          entityHasNoUSOwners: false,
          usOwners: [
            {
              name: 'Jane Smith',
              address: { country: 'US', structured: { address1: '1 Main St', city: 'Boston', zone: 'MA' } },
              tin: '123-45-6789',
            },
            { name: 'Bob Jones', address: { country: 'US' }, tin: '987654321' },
          ],
        }),
      );
      expect(getPart29Row(form, 1)).toEqual([
        'Jane Smith',
        '1 Main St, Boston, MA, United States of America',
        '123-45-6789',
      ]);
      expect(getPart29Row(form, 2)).toEqual(['Bob Jones', 'United States of America', '987654321']);
      expect(getPart29Row(form, 3)).toEqual([undefined, undefined, undefined]);
    });
  });

  describe('unicode values', () => {
    // Mimics clients (e.g. Python's `json.dumps`) that escape non-ASCII characters as `\uXXXX` sequences
    const encodeValuesWithAsciiEscapes = (values: Record<string, unknown>): string => {
      const json = JSON.stringify(values).replace(
        /[\u007f-\uffff]/g,
        c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
      );
      return Buffer.from(json).toString('base64');
    };

    const getW9Values = (name: string, signer = { firstName: 'John', lastName: 'Doe' }) => ({
      submitterType: 'Business',
      organizationName: `${name} Organization`,
      businessName: `${name} Business`,
      location: { country: 'US', structured: { address1: `${name} Street`, city: 'Test City' } },
      signer,
      isSigned: true,
    });

    const requestPDF = (formType: string, encodedValues: string, isFinal: boolean) =>
      request(app)
        .get(`/tax-forms/${formType}.pdf?values=${encodeURIComponent(encodedValues)}&isFinal=${isFinal}`)
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', chunk => chunks.push(Buffer.from(chunk)));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });

    const expectPDF = (response: request.Response) => {
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('application/pdf');
      expect((response.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    };

    for (const isFinal of [false, true]) {
      test(`renders unicode values sent as JSON escapes (isFinal=${isFinal})`, async () => {
        const encodedValues = encodeValuesWithAsciiEscapes(getW9Values('中文'));
        expect(Buffer.from(encodedValues, 'base64').toString()).toContain('\\u4e2d');
        expectPDF(await requestPDF('W9', encodedValues, isFinal));
      });

      // JSON.stringify always escapes these, so they never appear as raw characters in the request
      for (const [label, char] of [
        ['a control character', '\u0001'],
        ['a lone surrogate', '\ud800'],
      ]) {
        test(`renders values containing ${label} (isFinal=${isFinal})`, async () => {
          const encodedValues = encodeValues(getW9Values(`A${char}B`));
          expect(Buffer.from(encodedValues, 'base64').toString()).toContain(JSON.stringify(char).slice(1, -1));
          expectPDF(await requestPDF('W9', encodedValues, isFinal));
        });
      }
    }

    test('renders a signature with characters missing from the signature font', async () => {
      // `‰` is supported by the default font (so no custom font gets embedded) but not by the signature font
      const values = getW9Values('Acme', { firstName: 'John‰', lastName: 'Doe' });
      expectPDF(await requestPDF('W9', encodeValues(values), true));
    });
  });
});
