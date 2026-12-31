import { type SVGProps } from 'react'
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui'
import { CircleCheck, RotateCcw, Settings } from 'lucide-react'
import { IconDir } from '@/assets/custom/icon-dir'
import { Iconالتخطيطمدمج } from '@/assets/custom/icon-layout-compact'
import { Iconالتخطيطافتراضي } from '@/assets/custom/icon-layout-default'
import { IconالتخطيطFull } from '@/assets/custom/icon-layout-full'
import { Iconالشريط الجانبيعائم } from '@/assets/custom/icon-sidebar-floating'
import { Iconالشريط الجانبيداخلي } from '@/assets/custom/icon-sidebar-inset'
import { Iconالشريط الجانبيالشريط الجانبي } from '@/assets/custom/icon-sidebar-sidebar'
import { Iconالمظهرداكن } from '@/assets/custom/icon-theme-dark'
import { Iconالمظهرفاتح } from '@/assets/custom/icon-theme-light'
import { Iconالمظهرالنظام } from '@/assets/custom/icon-theme-system'
import { cn } from '@/lib/utils'
import { useاتجاه الكتابة } from '@/context/direction-provider'
import { type Collapsible, useالتخطيط } from '@/context/layout-provider'
import { useالمظهر } from '@/context/theme-provider'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useالشريط الجانبي } from './ui/sidebar'

export function ConfigDrawer() {
  const { setOpen } = useالشريط الجانبي()
  const { resetDir } = useاتجاه الكتابة()
  const { resetالمظهر } = useالمظهر()
  const { resetالتخطيط } = useالتخطيط()

  const handleاستعادة الافتراضي = () => {
    setOpen(true)
    resetDir()
    resetالمظهر()
    resetالتخطيط()
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          size='icon'
          variant='ghost'
          aria-label='فتح إعدادات المظهر'
          className='rounded-full'
        >
          <Settings aria-hidden='true' />
        </Button>
      </SheetTrigger>
      <SheetContent className='flex flex-col' dir='rtl'>
        <SheetHeader className='pb-0 text-start'>
          <SheetTitle>إعدادات المظهر</SheetTitle>
          <SheetDescription>
            اضبط مظهر المنصة وتخطيطها بما يناسب طريقة عملك.
          </SheetDescription>
        </SheetHeader>
        <div className='space-y-6 overflow-y-auto px-4'>
          <المظهرConfig />
          <الشريط الجانبيConfig />
          <التخطيطConfig />
          <DirConfig />
        </div>
        <SheetFooter className='gap-2'>
          <Button
            variant='destructive'
            onClick={handleاستعادة الافتراضي}
            aria-label='استعادة جميع الإعدادات إلى القيم الافتراضية'
          >
            استعادة الافتراضي
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function SectionTitle({
  title,
  showاستعادة الافتراضي = false,
  onاستعادة الافتراضي,
  resetAriaLabel,
  className,
}: {
  title: string
  showاستعادة الافتراضي?: boolean
  onاستعادة الافتراضي?: () => void
  /** Shown on the small per-section reset (RotateCcw) for accessibility and tests. */
  resetAriaLabel?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground',
        className
      )}
    >
      {title}
      {showاستعادة الافتراضي && onاستعادة الافتراضي && (
        <Button
          type='button'
          size='icon'
          variant='secondary'
          className='size-4 rounded-full'
          onClick={onاستعادة الافتراضي}
          aria-label={resetAriaLabel}
        >
          <RotateCcw className='size-3' />
        </Button>
      )}
    </div>
  )
}

function RadioGroupItem({
  item,
  isالمظهر = false,
}: {
  item: {
    value: string
    label: string
    icon: (props: SVGProps<SVGSVGElement>) => React.ReactElement
  }
  isالمظهر?: boolean
}) {
  return (
    <RadioGroupPrimitive.Item
      value={item.value}
      className={cn('group outline-none', 'transition duration-200 ease-in')}
      aria-label={`Select ${item.label.toLowerCase()}`}
      aria-describedby={`${item.value}-description`}
    >
      <div
        className={cn(
          'relative rounded-[6px] ring-[1px] ring-border',
          'group-data-[state=checked]:shadow-2xl group-data-[state=checked]:ring-primary',
          'group-focus-visible:ring-2'
        )}
        role='img'
        aria-hidden='false'
        aria-label={`${item.label} option preview`}
      >
        <CircleCheck
          className={cn(
            'size-6 fill-primary stroke-white',
            'group-data-[state=unchecked]:hidden',
            'absolute top-0 right-0 translate-x-1/2 -translate-y-1/2'
          )}
          aria-hidden='true'
        />
        <item.icon
          className={cn(
            !isالمظهر &&
              'fill-primary stroke-primary group-data-[state=unchecked]:fill-muted-foreground group-data-[state=unchecked]:stroke-muted-foreground'
          )}
          aria-hidden='true'
        />
      </div>
      <div
        className='mt-1 text-xs'
        id={`${item.value}-description`}
        aria-live='polite'
      >
        {item.label}
      </div>
    </RadioGroupPrimitive.Item>
  )
}

function المظهرConfig() {
  const { defaultالمظهر, theme, setالمظهر } = useالمظهر()
  return (
    <div>
      <SectionTitle
        title='المظهر'
        showاستعادة الافتراضي={theme !== defaultالمظهر}
        onاستعادة الافتراضي={() => setالمظهر(defaultالمظهر)}
        resetAriaLabel='استعادة الافتراضي theme preference to default'
      />
      <RadioGroupPrimitive.Root
        value={theme}
        onValueChange={setالمظهر}
        className='grid w-full max-w-md grid-cols-3 gap-4'
        aria-label='اختر مظهر المنصة'
        aria-describedby='theme-description'
      >
        {[
          {
            value: 'system',
            label: 'النظام',
            icon: Iconالمظهرالنظام,
          },
          {
            value: 'light',
            label: 'فاتح',
            icon: Iconالمظهرفاتح,
          },
          {
            value: 'dark',
            label: 'داكن',
            icon: Iconالمظهرداكن,
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} isالمظهر />
        ))}
      </RadioGroupPrimitive.Root>
      <div id='theme-description' className='sr-only'>
        اختر مظهر النظام أو الفاتح أو الداكن
      </div>
    </div>
  )
}

function الشريط الجانبيConfig() {
  const { defaultVariant, variant, setVariant } = useالتخطيط()
  return (
    <div className='max-md:hidden'>
      <SectionTitle
        title='الشريط الجانبي'
        showاستعادة الافتراضي={defaultVariant !== variant}
        onاستعادة الافتراضي={() => setVariant(defaultVariant)}
        resetAriaLabel='استعادة الافتراضي sidebar style to default'
      />
      <RadioGroupPrimitive.Root
        value={variant}
        onValueChange={setVariant}
        className='grid w-full max-w-md grid-cols-3 gap-4'
        aria-label='اختر نمط الشريط الجانبي'
        aria-describedby='sidebar-description'
      >
        {[
          {
            value: 'inset',
            label: 'داخلي',
            icon: Iconالشريط الجانبيداخلي,
          },
          {
            value: 'floating',
            label: 'عائم',
            icon: Iconالشريط الجانبيعائم,
          },
          {
            value: 'sidebar',
            label: 'الشريط الجانبي',
            icon: Iconالشريط الجانبيالشريط الجانبي,
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} />
        ))}
      </RadioGroupPrimitive.Root>
      <div id='sidebar-description' className='sr-only'>
        اختر نمط الشريط الجانبي الداخلي أو العائم أو القياسي
      </div>
    </div>
  )
}

function التخطيطConfig() {
  const { open, setOpen } = useالشريط الجانبي()
  const { defaultCollapsible, collapsible, setCollapsible } = useالتخطيط()

  const radioState = open ? 'default' : collapsible

  return (
    <div className='max-md:hidden'>
      <SectionTitle
        title='التخطيط'
        showاستعادة الافتراضي={radioState !== 'default'}
        onاستعادة الافتراضي={() => {
          setOpen(true)
          setCollapsible(defaultCollapsible)
        }}
        resetAriaLabel='استعادة الافتراضي layout options to default'
      />
      <RadioGroupPrimitive.Root
        value={radioState}
        onValueChange={(v) => {
          if (v === 'default') {
            setOpen(true)
            return
          }
          setOpen(false)
          setCollapsible(v as Collapsible)
        }}
        className='grid w-full max-w-md grid-cols-3 gap-4'
        aria-label='اختر نمط التخطيط'
        aria-describedby='layout-description'
      >
        {[
          {
            value: 'default',
            label: 'افتراضي',
            icon: Iconالتخطيطافتراضي,
          },
          {
            value: 'icon',
            label: 'مدمج',
            icon: Iconالتخطيطمدمج,
          },
          {
            value: 'offcanvas',
            label: 'كامل',
            icon: IconالتخطيطFull,
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} />
        ))}
      </RadioGroupPrimitive.Root>
      <div id='layout-description' className='sr-only'>
        اختر التخطيط الافتراضي أو المصغر أو الكامل
      </div>
    </div>
  )
}

function DirConfig() {
  const { defaultDir, dir, setDir } = useاتجاه الكتابة()
  return (
    <div>
      <SectionTitle
        title='اتجاه الكتابة'
        showاستعادة الافتراضي={defaultDir !== dir}
        onاستعادة الافتراضي={() => setDir(defaultDir)}
        resetAriaLabel='استعادة الافتراضي text direction to default'
      />
      <RadioGroupPrimitive.Root
        value={dir}
        onValueChange={setDir}
        className='grid w-full max-w-md grid-cols-3 gap-4'
        aria-label='اختر اتجاه الواجهة'
        aria-describedby='direction-description'
      >
        {[
          {
            value: 'ltr',
            label: 'من اليسار إلى اليمين',
            icon: (props: SVGProps<SVGSVGElement>) => (
              <IconDir dir='ltr' {...props} />
            ),
          },
          {
            value: 'rtl',
            label: 'من اليمين إلى اليسار',
            icon: (props: SVGProps<SVGSVGElement>) => (
              <IconDir dir='rtl' {...props} />
            ),
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} />
        ))}
      </RadioGroupPrimitive.Root>
      <div id='direction-description' className='sr-only'>
        اختر اتجاه العرض من اليسار إلى اليمين أو من اليمين إلى اليسار
      </div>
    </div>
  )
}
