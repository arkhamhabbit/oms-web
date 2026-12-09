import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { PlusIcon } from 'lucide-react'

import { DataTable } from '@/components/data-table/DataTable'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CatalogStatusBadges } from '@/components/catalog/CatalogStatusBadges'
import { ProductFormDialog } from '@/components/catalog/ProductFormDialog'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import { usePermissions } from '@/auth/usePermissions'
import type { CatalogStatus } from '@/lib/catalog-transitions'
import { useBrandsQuery } from '@/api/brands'
import {
  useProductsQuery,
  type ProductListItem,
  type ProductAudience,
  type ProductStatus,
} from '@/api/products'
import {
  ANY_AUDIENCE,
  ANY_STATUS,
  ANY_VISIBILITY,
  CATALOG_STATUS_LABEL,
  PRODUCT_AUDIENCE_LABEL,
  labelOf,
} from '@/lib/labels'

const PAGE_SIZE = 20
const STATUS_OPTIONS: ProductStatus[] = ['DRAFT', 'IN_REVIEW', 'ACTIVE', 'ARCHIVED']
const AUDIENCE_OPTIONS: ProductAudience[] = ['PUBLIC', 'TIER_RESTRICTED', 'CUSTOMER_RESTRICTED']

function ProductsPage() {
  useBreadcrumb([{ label: 'Products' }])
  const navigate = useNavigate()
  const { has } = usePermissions()
  const canWrite = has('catalog.product.write')

  const [pageIndex, setPageIndex] = React.useState(0)
  const [status, setStatus] = React.useState<ProductStatus | 'ALL'>('ALL')
  const [live, setLive] = React.useState<'ALL' | 'true' | 'false'>('ALL')
  const [audience, setAudience] = React.useState<ProductAudience | 'ALL'>('ALL')
  const [brandId, setBrandId] = React.useState<string | 'ALL'>('ALL')
  const [search, setSearch] = React.useState('')

  // All brands, for the filter select. Row brand names come from the list itself (`brandName`).
  const brandsQuery = useBrandsQuery({ page: 0, size: 200 })

  const productsQuery = useProductsQuery({
    page: pageIndex,
    size: PAGE_SIZE,
    status: status === 'ALL' ? undefined : status,
    live: live === 'ALL' ? undefined : live === 'true',
    audience: audience === 'ALL' ? undefined : audience,
    brandId: brandId === 'ALL' ? undefined : brandId,
    search,
  })

  const [formOpen, setFormOpen] = React.useState(false)
  const rows = productsQuery.data?.content ?? []

  const columns: ColumnDef<ProductListItem, unknown>[] = [
    { accessorKey: 'name', header: 'Name' },
    {
      id: 'brand',
      header: 'Brand',
      cell: ({ row }) => row.original.brandName ?? '—',
    },
    {
      id: 'primaryCategory',
      header: 'Primary category',
      cell: ({ row }) => row.original.primaryCategoryName ?? '—',
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <CatalogStatusBadges
          status={row.original.status as CatalogStatus}
          live={!!row.original.live}
        />
      ),
    },
    {
      id: 'variantCount',
      header: 'Variants',
      cell: ({ row }) => row.original.variantCount ?? '—',
    },
    {
      id: 'audience',
      header: 'Audience',
      cell: ({ row }) => labelOf(PRODUCT_AUDIENCE_LABEL, row.original.audience),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            placeholder="Search name, slug or SKU…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPageIndex(0)
            }}
            className="w-64"
          />
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value as ProductStatus | 'ALL')
              setPageIndex(0)
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{ANY_STATUS}</SelectItem>
              {STATUS_OPTIONS.map((s) => (
                <SelectItem key={s} value={s}>
                  {CATALOG_STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={live}
            onValueChange={(value) => {
              setLive(value as 'ALL' | 'true' | 'false')
              setPageIndex(0)
            }}
          >
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Live" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{ANY_VISIBILITY}</SelectItem>
              <SelectItem value="true">Live</SelectItem>
              <SelectItem value="false">Not live</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={brandId}
            onValueChange={(value) => {
              setBrandId(value)
              setPageIndex(0)
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Brand" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All brands</SelectItem>
              {(brandsQuery.data?.content ?? []).map((brand) => (
                <SelectItem key={brand.id} value={brand.id!}>
                  {brand.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={audience}
            onValueChange={(value) => {
              setAudience(value as ProductAudience | 'ALL')
              setPageIndex(0)
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Audience" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{ANY_AUDIENCE}</SelectItem>
              {AUDIENCE_OPTIONS.map((a) => (
                <SelectItem key={a} value={a}>
                  {PRODUCT_AUDIENCE_LABEL[a]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button disabled={!canWrite} onClick={() => setFormOpen(true)}>
          <PlusIcon /> New product
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        isLoading={productsQuery.isLoading}
        emptyMessage="No products match these filters."
        onRowClick={(product) => navigate(`/products/${product.id}`)}
        serverPagination={{
          pageIndex,
          pageSize: PAGE_SIZE,
          pageCount: productsQuery.data?.totalPages ?? 0,
          totalElements: productsQuery.data?.totalElements ?? 0,
          onPageIndexChange: setPageIndex,
        }}
      />

      <ProductFormDialog open={formOpen} onOpenChange={setFormOpen} />
    </div>
  )
}

export default ProductsPage
