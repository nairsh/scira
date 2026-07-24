// /components/message-parts/tool-stock-chart.tsx
import React from 'react';
import { InteractiveStockChart, StockChartLoader } from '@/components/message-parts/dynamic-imports';

export function renderStockChartTool(
  part: any,
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
    return (
      <StockChartLoader
        key={`${messageIndex}-${partIndex}-tool`}
        title={part.input?.title || 'Preparing financial analysis...'}
        input={part.input}
      />
    );
  case 'output-available':
    return (
      <InteractiveStockChart
        key={`${messageIndex}-${partIndex}-tool`}
        title={part.input.title}
        chart={{
          ...part.output.chart,
          x_scale: 'datetime',
        }}
        data={part.output.chart.elements}
        stock_symbols={part.input.companies || []}
        currency_symbols={
          part.output.currency_symbols ||
          part.input.currency_symbols ||
          part.input.companies?.map(() => 'USD') || ['USD']
        }
        interval={part.input.time_period || '1 year'}
        resolved_companies={
          part.output.resolved_companies?.map((company: any) => ({
            ...company,
            ticker: company.ticker || company.name || 'N/A',
          })) || []
        }
        earnings_data={
          part.output.earnings_data?.map((earning: any) => ({
            ...earning,
            ticker: earning.ticker || 'N/A',
          })) || []
        }
        news_results={part.output.news_results}
        sec_filings={
          part.output.sec_filings?.map((filing: any) => ({
            id: filing.id,
            title: filing.title,
            url: filing.url,
            content: filing.content,
            metadata: filing.metadata,
            requestedCompany: 'requestedCompany' in filing ? String(filing.requestedCompany) : 'N/A',
            requestedFilingType:
              'requestedFilingType' in filing
                ? String(filing.requestedFilingType)
                : 'form_type' in filing
                  ? String(filing.form_type)
                  : '10-K',
          })) || []
        }
        company_statistics={part.output.company_statistics}
        balance_sheets={part.output.balance_sheets}
        income_statements={part.output.income_statements}
        cash_flows={part.output.cash_flows}
        dividends_data={part.output.dividends_data}
        insider_transactions={part.output.insider_transactions}
        market_movers={part.output.market_movers}
      />
    );
}
  return null;
}
