'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Folder, ChevronLeft, ChevronRight, ArrowRight, Trash2, Eye, PencilLine } from 'lucide-react';
import type { Catalog, Content, Folder as FolderType } from '@/lib/types';
import { TYPE_LABEL, STATUS_LABEL } from '@/lib/types';
import {
  byOrder,
  descendants,
  filterSearchMatchReasons,
  trail,
  folderDeleteBlockers,
  SEARCH_CATEGORIES,
  SEARCH_CATEGORY_LABEL,
  suggestForCategory,
} from '@/lib/catalog';
import {
  composeSearchQuery,
  splitSearchQuery,
  useCatalogSearch,
} from '@/hooks/use-catalog-search';
import type { SearchCategory } from '@/lib/catalog-search';
import { useFolderDelete } from '@/hooks/use-folder-delete';
import { useContentDelete } from '@/hooks/use-content-delete';
import { useEnrichedProductLabels } from '@/hooks/use-enriched-product-labels';
import { Empty } from '../ui';
import { ContentThumb } from '../content-thumb';
import { prefetchContent } from '@/lib/content-prefetch';
import { CmsFolderCard } from '../cms-folder-card';
import { ContentDeleteConfirm } from './content-delete-confirm';
import { FolderDeleteConfirm } from './folder-delete-confirm';
import { splitProductTitleDimensions } from '@/lib/product-title-dimensions';

type StatusFilter = 'all' | Content['status'];
const STATUS_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'published', label: '已發布' },
  { id: 'draft', label: '草稿' },
  { id: 'archived', label: '已下架' },
];
const PAGE_SIZE = 10;

/** Linked products as "brand / name / code" for the CMS table, name without size or colour suffix. */
function tableProducts(data: Catalog, content: Content) {
  return [
    ...(content.eshopProducts ?? []).map((p) => ({ key: p.url, brand: p.brand, name: p.title, code: p.sku })),
    ...(content.productIds ?? []).flatMap((id) => {
      const p = data.products.find((item) => item.id === id);
      return p ? [{ key: p.id, brand: p.brand, name: p.name, code: p.code }] : [];
    }),
  ].map((p) => {
    let name = splitProductTitleDimensions(p.name).displayTitle.replace(/\s+-\s+[^-]*$/, '');
    if (p.brand && name.toLocaleLowerCase().startsWith(p.brand.toLocaleLowerCase())) name = name.slice(p.brand.length).trim();
    return { ...p, name };
  });
}

export function FolderBrowser({
  data,
  folder,
  cms,
  navigate,
  edit,
  saved,
}: {
  data: Catalog;
  folder: FolderType;
  cms: boolean;
  navigate: (id: string, admin?: boolean, content?: string) => void;
  edit: (c: Content) => void;
  saved: () => void;
}) {
  const [input, setInput] = useState('');
  const [activeCategory, setActiveCategory] = useState<SearchCategory | null>(null);
  const composedQuery = composeSearchQuery(activeCategory, input);
  const {
    deleteError,
    requestDelete,
    pendingDelete,
    cancelDelete,
    confirmDelete,
    deleting,
  } = useFolderDelete(data, saved);
  const {
    results,
    vocabulary,
    scope,
    pending,
    active: searching,
  } = useCatalogSearch(data, folder.id, composedQuery, { includeDrafts: cms, debounceMs: 220 });

  const suggestionCategory = activeCategory ?? splitSearchQuery(composedQuery).category;
  const suggestions = useMemo(() => {
    if (!suggestionCategory) return [];
    const items = suggestForCategory(vocabulary, suggestionCategory, input, 6);
    if (suggestionCategory === 'product') {
      return items.filter((term) => !/^\d{4,}$/.test(term.trim()));
    }
    return items;
  }, [suggestionCategory, input, vocabulary]);

  const folders = composedQuery
    ? results?.folders.map((entry) => entry.item) || []
    : data.folders.filter((f) => f.parentId === folder.id).sort(byOrder);
  // Designer review: the CMS table covers this folder and everything below it.
  const branch = useMemo(() => descendants(data.folders, folder.id), [data.folders, folder.id]);
  const scopedContents = composedQuery
    ? results?.contents.map((entry) => entry.item) || []
    : data.contents
        .filter((c) => (cms ? branch.has(c.folderId) : c.folderId === folder.id) && (cms || c.status === 'published'))
        .sort(byOrder);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [statusFilter, composedQuery, folder.id]);
  const filteredContents = cms && statusFilter !== 'all'
    ? scopedContents.filter((c) => c.status === statusFilter)
    : scopedContents;
  const pageCount = Math.max(1, Math.ceil(filteredContents.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const contents = cms
    ? filteredContents.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
    : filteredContents;
  const contentReasons = new Map(
    results?.contents.map((entry) => [entry.item.id, entry.reasons]) ?? [],
  );
  const productLabelMap = useEnrichedProductLabels(data, contents, composedQuery);
  const {
    selectedIds,
    selectedCount,
    allSelected,
    someSelected,
    toggle,
    toggleAll,
    requestDeleteSelected,
    pendingDelete: pendingContentDelete,
    cancelDelete: cancelContentDelete,
    confirmDelete: confirmContentDelete,
    deleting: deletingContent,
    contentDeleteError,
  } = useContentDelete(contents, saved);
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected && !allSelected;
    }
  }, [someSelected, allSelected]);
  const total = searching ? folders.length + contents.length : 0;
  const showSuggestions =
    suggestions.length > 0 &&
    suggestionCategory &&
    !(searching && !pending && total > 0);
  return (
    <>
      <div className="search-bar">
        <Search size={21} />
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={cms ? '搜尋內容名稱、品牌、產品或標籤' : '搜尋產品名稱、品牌、顏色或設計風格'}
          aria-label="搜尋此目錄"
        />
        {(input || activeCategory) && (
          <button
            className="text-btn"
            onClick={() => {
              setInput('');
              setActiveCategory(null);
            }}
          >
            清除
          </button>
        )}

      </div>
      {/* Figma 管理员视图: one search box, no category chips; the search covers every field. */}
      {!cms && (
      <div className="search-chips cms-search-chips" aria-label="搜尋分類">
        {SEARCH_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            className={`search-chip${activeCategory === category || splitSearchQuery(composedQuery).category === category ? ' search-chip-active' : ''}`}
            onClick={() => {
              setActiveCategory(category);
              setInput('');
            }}
          >
            {SEARCH_CATEGORY_LABEL[category]}
          </button>
        ))}
      </div>
      )}
      {showSuggestions && (
        <ul className="search-suggestions cms-search-suggestions" aria-label="建議搜尋詞">
          {suggestions.map((term) => {
            const category = suggestionCategory!;
            return (
              <li key={`${category}-${term}`}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory(category);
                    setInput(term);
                  }}
                >
                  {term}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!cms && (
      <p className="scope-note">
        搜尋範圍：
        {trail(data.folders, folder.id)
          .map((f) => f.name)
          .join(' / ')}
        　<span>共 {scope.contentCount} 項可搜內容 · 不包含上層或其他目錄</span>
      </p>
      )}
      {deleteError && (
        <p className="error" role="alert">
          {deleteError}
        </p>
      )}
      {pending ? (
        <div className="loading">搜尋中…</div>
      ) : (
        <>
          {folders.length > 0 && (
            <>
              <div className="list-title">
                <h2>{searching ? '相關資料夾' : '資料夾'}</h2>
                <span>{folders.length} 個</span>
              </div>
              <div className={`folder-grid ${cms ? 'folder-grid-managed' : ''}`}>
                {folders.map((f, i) => {
                  const meta = searching
                    ? trail(data.folders, f.id)
                        .slice(0, -1)
                        .map((p) => p.name)
                        .join(' / ')
                    : `${data.folders.filter((x) => x.parentId === f.id).length} 個資料夾 · ${data.contents.filter((c) => c.folderId === f.id && (cms || c.status === 'published')).length} 項內容`;
                  if (cms) {
                    const blockers = folderDeleteBlockers(data, f.id);
                    return (
                      <CmsFolderCard
                        key={f.id}
                        name={f.name}
                        meta={meta}
                        tone={i}
                        onOpen={() => navigate(f.id, cms)}
                        onDelete={() => requestDelete(f)}
                        deleteTitle={
                          blockers.length
                            ? `刪除 ${f.name}（含子目錄及內容）`
                            : `刪除 ${f.name}`
                        }
                      />
                    );
                  }
                  return (
                    <button className="folder-card" key={f.id} onClick={() => navigate(f.id)}>
                      <div className="folder-icon">
                        <Folder size={25} strokeWidth={1.3} />
                      </div>
                      <div>
                        <strong>{f.name}</strong>
                        <small>{meta}</small>
                      </div>
                      <ChevronRight size={17} />
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {cms && scopedContents.length > 0 && (
            <>
              <div className="cms-status-bar">
                <div className="cms-status-tabs" role="tablist" aria-label="內容狀態">
                  {STATUS_TABS.map((tab) => {
                    const count = tab.id === 'all' ? scopedContents.length : scopedContents.filter((c) => c.status === tab.id).length;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={statusFilter === tab.id}
                        className={statusFilter === tab.id ? 'is-active' : undefined}
                        onClick={() => setStatusFilter(tab.id)}
                      >
                        {tab.label} <span>{count}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="list-title-actions">
                  {selectedCount > 0 && (
                    <button
                      type="button"
                      className="secondary content-delete-selected"
                      onClick={requestDeleteSelected}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      刪除已選（{selectedCount}）
                    </button>
                  )}
                  <span className="cms-scope-note">範圍：{folder.name}及下層目錄</span>
                </div>
              </div>
              <div className="table-wrap cms-content-table">
                <table>
                  <thead>
                    <tr>
                      <th className="table-check">
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleAll}
                          aria-label="全選內容"
                        />
                      </th>
                      <th>展示內容</th>
                      <th>包含品牌產品</th>
                      <th>標籤</th>
                      <th>狀態</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contents.map((c) => {
                      const products = tableProducts(data, c);
                      const visibleReasons = filterSearchMatchReasons(
                        contentReasons.get(c.id) ?? [],
                        productLabelMap.get(c.id) ?? [],
                      );
                      const checked = selectedIds.has(c.id);
                      const tags = c.tags ?? [];
                      return (
                        <tr key={c.id} className={checked ? 'table-row-selected' : undefined}>
                          <td className="table-check">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(c.id)}
                              aria-label={`選取 ${c.name}`}
                            />
                          </td>
                          <td className="cms-content-cell">
                            {c.fileName && <small className="cms-file-name">{c.fileName.split(',')[0]}</small>}
                            <strong>{c.name}</strong>
                            <small>
                              {trail(data.folders, c.folderId).at(-1)?.name}
                              {' · '}
                              {c.salesKit ? 'Sales Kit' : TYPE_LABEL[c.type]}
                              {' · '}共 {products.length} 項產品
                            </small>
                            {visibleReasons.length ? (
                              <small className="search-match-reasons">
                                {visibleReasons
                                  .map((reason) => `${reason.label}：${reason.value}`)
                                  .join(' · ')}
                              </small>
                            ) : null}
                          </td>
                          <td className="cms-products-cell">
                            {products.length ? (
                              <ul>
                                {products.slice(0, 12).map((p) => (
                                  <li key={p.key}>
                                    {p.brand && <span className="cms-brand">{p.brand}</span>}
                                    <span className="cms-product-name">{p.name}</span>
                                    {p.code && <small>{p.code}</small>}
                                  </li>
                                ))}
                                {products.length > 12 && <li className="cms-more">另有 {products.length - 12} 件</li>}
                              </ul>
                            ) : (
                              <span className="muted">未連結產品</span>
                            )}
                          </td>
                          <td className="cms-tags-cell">
                            <div className="cms-tag-list">
                              {tags.slice(0, 6).map((tag) => (
                                <span key={tag} className="cms-tag">{tag}</span>
                              ))}
                              {tags.length > 6 && <span className="cms-tag cms-more">+{tags.length - 6}</span>}
                            </div>
                          </td>
                          <td>
                            <span className={`status ${c.status}`}>{STATUS_LABEL[c.status]}</span>
                          </td>
                          <td className="cms-actions-cell">
                            <button
                              type="button"
                              className="cms-action-view"
                              aria-label={`預覽 ${c.name}`}
                              onClick={() => navigate(folder.id, true, c.id)}
                            >
                              <Eye size={16} aria-hidden="true" />
                              瀏覽
                            </button>
                            <button
                              type="button"
                              className="cms-action-edit"
                              aria-label={`編輯 ${c.name}`}
                              onClick={() => edit(c)}
                            >
                              <PencilLine size={16} aria-hidden="true" />
                              編輯
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!contents.length && <p className="cms-empty-filter">此狀態暫時沒有內容。</p>}
              </div>
              <div className="cms-pager">
                <span>
                  {filteredContents.length
                    ? `顯示 ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filteredContents.length)} 項，共 ${filteredContents.length} 項內容`
                    : '共 0 項內容'}
                </span>
                {pageCount > 1 && (
                  <nav aria-label="內容分頁">
                    <button type="button" aria-label="上一頁內容" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
                      <ChevronLeft size={16} />
                    </button>
                    {Array.from({ length: pageCount }, (_, i) => i + 1)
                      .filter((n) => n === 1 || n === pageCount || Math.abs(n - currentPage) <= 1)
                      .map((n, i, shown) => (
                        <span key={n}>
                          {i > 0 && n - shown[i - 1] > 1 && <i aria-hidden="true">…</i>}
                          <button
                            type="button"
                            className={n === currentPage ? 'is-active' : undefined}
                            aria-current={n === currentPage ? 'page' : undefined}
                            onClick={() => setPage(n)}
                          >
                            {n}
                          </button>
                        </span>
                      ))}
                    <button type="button" aria-label="下一頁內容" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>
                      <ChevronRight size={16} />
                    </button>
                  </nav>
                )}
              </div>
            </>
          )}
          {!cms && contents.length > 0 && (
            <>
              <div className="list-title">
                <h2>{searching ? '搜尋結果' : '展示內容'}</h2>
                <span>{contents.length} 項</span>
              </div>
              <div className="content-grid">
                  {contents.map((c) => {
                    const products = productLabelMap.get(c.id) ?? [];
                    const visibleReasons = filterSearchMatchReasons(
                      contentReasons.get(c.id) ?? [],
                      products,
                    );
                    return (
                    <button
                      key={c.id}
                      className="content-card"
                      onMouseEnter={() => prefetchContent(c)}
                      onFocus={() => prefetchContent(c)}
                      onClick={() => navigate(folder.id, cms, c.id)}
                    >
                      <div className="content-image">
                        <ContentThumb content={c} />
                        <span className="type-badge">
                          {c.salesKit ? 'Sales Kit' : TYPE_LABEL[c.type]}
                        </span>
                      </div>
                      <div className="content-info">
                        <h3>{c.name}</h3>
                        <small>
                          {trail(data.folders, c.folderId)
                            .slice(-2)
                            .map((f) => f.name)
                            .join(' / ')}
                        </small>
                        {products.length > 0 && (
                          <small className="search-content-products">
                            包含產品：{products.join(' · ')}
                          </small>
                        )}
                        {visibleReasons.length ? (
                          <small className="search-match-reasons">
                            {visibleReasons
                              .map((reason) => `${reason.label}：${reason.value}`)
                              .join(' · ')}
                          </small>
                        ) : null}
                        <span>
                          開啟展示
                          <ArrowRight size={16} />
                        </span>
                      </div>
                    </button>
                    );
                  })}
                </div>
            </>
          )}
          {!folders.length && !scopedContents.length && (
            <Empty title={searching ? '此目錄內找不到相關內容' : undefined}>
              {searching
                ? '試試其他產品名稱、品牌、顏色或風格，或點選上方分類查看建議詞。搜尋不會擴大至其他目錄。'
                : cms
                  ? '可按「上載內容」新增圖片、PDF、影片或連結。'
                  : undefined}
            </Empty>
          )}
        </>
      )}
      {pendingDelete && (
        <FolderDeleteConfirm
          name={pendingDelete.folder.name}
          root={pendingDelete.root}
          warnings={pendingDelete.warnings}
          deleting={deleting}
          error={deleteError}
          onConfirm={() => void confirmDelete()}
          onCancel={cancelDelete}
        />
      )}
      {pendingContentDelete && (
        <ContentDeleteConfirm
          items={pendingContentDelete}
          deleting={deletingContent}
          error={contentDeleteError}
          onConfirm={() => void confirmContentDelete()}
          onCancel={cancelContentDelete}
        />
      )}
    </>
  );
}
