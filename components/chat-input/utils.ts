// /components/chat-input/utils.ts
// Shared pure helpers extracted from form-component.tsx

import type React from 'react';
import type { DiscountConfig } from '@/lib/discount';
import { PRICING } from '@/lib/constants';
import type { PricingTier } from '@/components/chat-input/types';

export type { PricingTier };

/** Supported document MIME types for file_query_search tool (CSV, DOCX, XLSX, XLS) */
export const DOCUMENT_MIME_TYPES = [
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-excel', // .xls
] as const;

const FILE_MEDIA_TYPES_BY_EXTENSION: Record<string, string> = {
  '.csv': 'text/csv',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** Browsers may leave File.type empty for Office files; infer it from the extension. */
export function getFileMediaType(file: Pick<File, 'name' | 'type'>): string {
  const browserType = file.type.trim().toLowerCase();
  if (browserType) return browserType;

  const filename = file.name.toLowerCase();
  const extension = Object.keys(FILE_MEDIA_TYPES_BY_EXTENSION).find((candidate) => filename.endsWith(candidate));
  return extension ? FILE_MEDIA_TYPES_BY_EXTENSION[extension] : '';
}

/**
 * Strip the active trigger character (@ or /) and any typed filter from the input,
 * then restore the caret near the strip point. Shared by handleTriggerSelect,
 * handleTriggerTempSelect, and handleTriggerMultiAgentSelect.
 */
export function stripTriggerFromInput(
  textarea: HTMLTextAreaElement | null,
  trigger: '@' | '/' | null,
  setInput: (input: string) => void,
  inputRef: React.RefObject<HTMLTextAreaElement | null>,
) {
  if (textarea && trigger) {
    const val = textarea.value;
    const cursorPos = textarea.selectionStart ?? val.length;
    // Walk backwards from cursor to find the trigger character
    let tPos = -1;
    for (let i = cursorPos - 1; i >= 0; i--) {
      if (val[i] === trigger) {
        tPos = i;
        break;
      }
      if (val[i] === ' ' || val[i] === '\n') break;
    }
    if (tPos !== -1) {
      const before = val.slice(0, tPos);
      const after = val.slice(cursorPos);
      const newVal = (before + after).trimStart();
      setInput(newVal);
      requestAnimationFrame(() => {
        if (inputRef.current) {
          const newPos = Math.min(tPos, newVal.length);
          inputRef.current.setSelectionRange(newPos, newPos);
          inputRef.current.focus();
        }
      });
    }
  }
}

/** Calculate Pro pricing with optional student discounts */
export function calculatePricing(discountConfig: DiscountConfig | null, isIndia: boolean): PricingTier {
  const defaultUSDPrice = PRICING.PRO_MONTHLY;
  const defaultINRPrice = PRICING.PRO_MONTHLY_INR;

  // Check if student discount is active
  if (!discountConfig || !discountConfig.enabled || !discountConfig.isStudentDiscount) {
    return {
      usd: { originalPrice: defaultUSDPrice, finalPrice: defaultUSDPrice, hasDiscount: false },
      inr: isIndia ? { originalPrice: defaultINRPrice, finalPrice: defaultINRPrice, hasDiscount: false } : null,
    };
  }

  // USD pricing with student discount
  const usdPricing = discountConfig.finalPrice
    ? {
        originalPrice: defaultUSDPrice,
        finalPrice: discountConfig.finalPrice,
        hasDiscount: true,
      }
    : {
        originalPrice: defaultUSDPrice,
        finalPrice: defaultUSDPrice,
        hasDiscount: false,
      };

  // INR pricing with student discount - show if available in discount config
  let inrPricing: { originalPrice: number; finalPrice: number; hasDiscount: boolean } | null = null;
  if (discountConfig.inrPrice || isIndia) {
    inrPricing = discountConfig.inrPrice
      ? {
          originalPrice: defaultINRPrice,
          finalPrice: discountConfig.inrPrice,
          hasDiscount: true,
        }
      : {
          originalPrice: defaultINRPrice,
          finalPrice: defaultINRPrice,
          hasDiscount: false,
        };
  }

  return {
    usd: usdPricing,
    inr: inrPricing,
  };
}
