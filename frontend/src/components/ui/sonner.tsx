'use client'

import { Toaster as Sonner, type ToasterProps } from 'sonner'
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
  XIcon,
} from 'lucide-react'

/** Escuras nos dois temas, no canto inferior direito (Figma "Mensagens curtas"). */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      closeButton
      offset={32}
      containerAriaLabel="Mensagens"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4.5 text-acento-claro" />,
        info: <InfoIcon className="size-4.5 text-acento-claro" />,
        warning: <TriangleAlertIcon className="size-4.5 text-[#ff9d8e]" />,
        error: <OctagonXIcon className="size-4.5 text-[#ff9d8e]" />,
        loading: <Loader2Icon className="size-4.5 animate-spin" />,
        close: <XIcon className="size-4" />,
      }}
      style={
        {
          '--width': '420px',
          '--normal-bg': 'var(--color-fundo-inverso)',
          '--normal-text': '#ffffff',
          '--normal-border': 'rgb(255 255 255 / 10%)',
          '--border-radius': '12px',
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: 'Fechar mensagem',
        classNames: {
          toast: 'cn-toast font-sans! gap-3! px-4.5! py-3.5!',
          icon: 'm-0!',
          title: 'font-medium!',
          actionButton: 'bg-transparent! px-1! text-[0.8125rem]! font-semibold! text-acento-claro!',
          // no fim da linha, e não no canto de fora
          closeButton:
            'static! order-last! shrink-0 transform-none! border-0! bg-transparent! text-[#9db5ac]! hover:text-white!',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
