import React, { useMemo } from 'react';
import { ExternalLink, Megaphone, ShoppingBag, Sparkles } from 'lucide-react';
import {
  getRotatedToolRecommendation,
  trackToolAffiliateClick,
} from '../config/monetizationCatalog';

interface AffiliateRecommendationCardProps {
  category?: string | null;
  placement?: string;
  className?: string;
}

export default function AffiliateRecommendationCard({
  category,
  placement = 'toolbrasil_bottom',
  className = '',
}: AffiliateRecommendationCardProps) {
  const { category: normalizedCategory, product, shopeeUrl, mercadoLivreUrl, amazonUrl } = useMemo(
    () => getRotatedToolRecommendation(category),
    [category]
  );

  const track = (network: 'shopee' | 'mercadolivre' | 'amazon' | 'sponsor', productId = product.id) => {
    trackToolAffiliateClick({
      network,
      category: normalizedCategory,
      productId,
      placement,
    });
  };

  return (
    <aside
      aria-label="Recomendação contextual de produto"
      className={`mt-8 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20 p-5 sm:p-6 shadow-xs font-sans ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70">
          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Recomendação Prática</span>
        </span>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50">
          <Sparkles className="w-3 h-3" aria-hidden="true" />
          <span>{product.badge}</span>
        </span>
      </div>

      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
            {product.title}
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
            {product.benefit}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <a
            href={shopeeUrl}
            target="_blank"
            rel="noopener noreferrer nofollow sponsored"
            onClick={() => track('shopee')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors whitespace-nowrap"
          >
            <span>Shopee</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <a
            href={mercadoLivreUrl}
            target="_blank"
            rel="noopener noreferrer nofollow sponsored"
            onClick={() => track('mercadolivre')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-yellow-400 hover:bg-yellow-500 text-slate-900 font-bold text-xs rounded-xl shadow-xs transition-colors whitespace-nowrap"
          >
            <span>Mercado Livre</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <a
            href={amazonUrl}
            target="_blank"
            rel="noopener noreferrer nofollow sponsored"
            onClick={() => track('amazon')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-xs rounded-xl shadow-xs transition-colors whitespace-nowrap"
          >
            <span>Amazon</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="border-t border-amber-200/60 dark:border-slate-800 pt-3 mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <p className="leading-snug m-0">
          Links de afiliado (Shopee, Mercado Livre e Amazon) — sem custo extra para você.
        </p>
        <a
          href="/anuncie"
          onClick={() => track('sponsor', 'midia-kit-toolbrasil')}
          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 shrink-0"
        >
          <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Anuncie na Tool Brasil →</span>
        </a>
      </div>
    </aside>
  );
}
