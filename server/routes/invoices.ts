import express from 'express';
import { gql } from '@apollo/client/index.js';

import { authenticateRequest, AuthorizationHeaders } from '../lib/authentication.js';
import { adaptApolloError, createClient } from '../lib/apollo-client.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../lib/errors.js';
import { sendPDFResponse } from '../lib/pdf.js';
import { getAddressLines, getHostInvoiceTemplate } from '../lib/host-invoice-templates.js';
import HostInvoice, { HostInvoiceData } from '../components/invoices/HostInvoice.js';
import { HostInvoiceByTransactionQuery } from '../graphql/types/v2/graphql.js';

const router = express.Router();

const hostInvoiceHostFieldsFragment = gql`
  fragment HostInvoiceHostFields on Account {
    id
    slug
    name
    legalName
    imageUrl(height: 200)
    website
    settings
    location {
      address
      country
    }
  }
`;

// Invoices are issued by the host, so they are based on the CREDIT side of the contribution
const hostInvoiceTransactionFragment = gql`
  fragment HostInvoiceTransactionFields on Transaction {
    id
    legacyId
    type
    kind
    createdAt
    clearedAt
    description
    invoiceTemplate
    isRefund
    isRefunded
    host {
      ...HostInvoiceHostFields
    }
    amountInHostCurrency {
      valueInCents
      currency
    }
    fromAccount {
      id
      slug
      name
      legalName
      emails
      location {
        address
        country
      }
    }
    toAccount {
      id
      name
    }
    order {
      id
      description
      tax {
        type
        idNumber
      }
      tier {
        id
        invoiceTemplate
      }
    }
  }
  ${hostInvoiceHostFieldsFragment}
`;

type InvoiceTransaction = NonNullable<NonNullable<HostInvoiceByTransactionQuery['transaction']>>;

// The API error is reduced to its message when adapted, so we log the details (GraphQL errors, extensions, HTTP status)
const logApiError = (error: unknown, variables: Record<string, unknown>) => {
  const { graphQLErrors, networkError } = error as {
    graphQLErrors?: ReadonlyArray<{ message: string; path?: ReadonlyArray<string | number>; extensions?: unknown }>;
    networkError?: { statusCode?: number; message?: string; result?: unknown };
  };
  console.error(
    'Host invoice API error',
    JSON.stringify({
      variables,
      message: (error as Error)?.message,
      graphQLErrors: graphQLErrors?.map(e => ({ message: e.message, path: e.path, extensions: e.extensions })),
      networkError: networkError && {
        statusCode: networkError.statusCode,
        message: networkError.message,
        result: networkError.result,
      },
    }),
  );
};

const executeQuery = async <Result>(
  query: ReturnType<typeof gql>,
  variables: Record<string, unknown>,
  authorizationHeaders: AuthorizationHeaders,
): Promise<Result> => {
  const client = createClient(authorizationHeaders);
  let response;
  try {
    response = await client.query<Result>({ query, variables, fetchPolicy: 'no-cache' });
  } catch (e) {
    logApiError(e, variables);
    throw adaptApolloError(e);
  }

  if (response.error) {
    logApiError(response.error, variables);
    throw adaptApolloError(response.error);
  } else if (!response.data) {
    throw new Error('Missing response data');
  }

  return response.data;
};

const getInvoiceFromTransaction = (transaction: InvoiceTransaction): HostInvoiceData => {
  const fromAccount = transaction.fromAccount;
  if (!fromAccount) {
    throw new Error('Could not find the contributor of this transaction');
  }

  return {
    number: String(transaction.legacyId),
    date: transaction.createdAt,
    paymentDate: transaction.clearedAt || transaction.createdAt,
    currency: transaction.amountInHostCurrency.currency as string,
    description:
      transaction.order?.description ||
      transaction.description ||
      `Contribution to ${transaction.toAccount?.name || 'the collective'}`,
    amountInCents: transaction.amountInHostCurrency.valueInCents as number,
    billTo: {
      name: fromAccount.legalName || fromAccount.name || fromAccount.slug,
      lines: getAddressLines(fromAccount.location),
      taxId: transaction.order?.tax?.idNumber
        ? `${transaction.order.tax.type || 'VAT'}# ${transaction.order.tax.idNumber}`
        : null,
    },
    contact: fromAccount.emails?.[0],
  };
};

const fetchTransaction = async (transactionUuid: string, authorizationHeaders: AuthorizationHeaders) => {
  const query = gql`
    query HostInvoiceByTransaction($transactionUuid: String!) {
      transaction(id: $transactionUuid) {
        id
        type
        kind
        permissions {
          canDownloadInvoice
        }
        ...HostInvoiceTransactionFields
        ... on Debit {
          oppositeTransaction {
            id
            type
            kind
            permissions {
              canDownloadInvoice
            }
            ...HostInvoiceTransactionFields
          }
        }
      }
    }
    ${hostInvoiceTransactionFragment}
  `;

  const data = await executeQuery<HostInvoiceByTransactionQuery>(query, { transactionUuid }, authorizationHeaders);
  const transaction = data.transaction;
  if (!transaction) {
    throw new NotFoundError(`Transaction ${transactionUuid} not found`);
  } else if (!transaction.permissions.canDownloadInvoice) {
    throw new ForbiddenError(`You don't have permission to download this transaction's invoice`);
  }

  return transaction;
};

router.options('/:hostSlug/transaction/:transactionUuid/:filename.pdf', (req, res) => {
  res.sendStatus(204);
});

router.get('/:hostSlug/transaction/:transactionUuid/:filename.pdf', async (req, res) => {
  const { hostSlug, transactionUuid } = req.params;
  const authorizationHeaders = authenticateRequest(req);
  let transaction = await fetchTransaction(transactionUuid, authorizationHeaders);
  if (transaction.type === 'DEBIT' && 'oppositeTransaction' in transaction && transaction.oppositeTransaction) {
    transaction = transaction.oppositeTransaction as InvoiceTransaction; // The host is on the CREDIT side
  }

  if (!transaction.host || transaction.host.slug !== hostSlug) {
    throw new NotFoundError(`Transaction ${transactionUuid} doesn't belong to host ${hostSlug}`);
  } else if (transaction.kind !== 'CONTRIBUTION') {
    throw new BadRequestError('Only contributions can be invoiced');
  } else if (transaction.isRefund || transaction.isRefunded) {
    throw new BadRequestError("Refunded contributions can't be invoiced");
  }

  const invoiceTemplateName = transaction.invoiceTemplate || transaction.order?.tier?.invoiceTemplate;
  const template = await getHostInvoiceTemplate(transaction.host, invoiceTemplateName);
  const invoice = getInvoiceFromTransaction(transaction);
  await sendPDFResponse(res, HostInvoice, {
    template,
    invoice: { ...invoice, number: `${template.numberPrefix}${invoice.number}` },
  });
});

export default router;
