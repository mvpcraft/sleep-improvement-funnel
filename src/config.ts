export const GTM_WEB_ID = process.env.REACT_APP_GTM_WEB_ID as string
export const GTM_SERVER_ID = process.env.REACT_APP_GTM_SERVER_ID as string
export const META_PIXEL_ID = process.env.REACT_APP_META_PIXEL_ID as string
export const META_PIXEL_ID_SECONDARY = process.env.REACT_APP_META_PIXEL_ID_SECONDARY as string

export const META_EVENT_LEAD = (process.env.REACT_APP_META_EVENT_LEAD as string) || 'meta_lead'
export const META_EVENT_VIEW_CONTENT =
  (process.env.REACT_APP_META_EVENT_VIEW_CONTENT as string) || 'meta_view_content'
export const META_EVENT_INITIATE_CHECKOUT =
  (process.env.REACT_APP_META_EVENT_INITIATE_CHECKOUT as string) || 'meta_initiate_checkout'
export const META_EVENT_PURCHASE = (process.env.REACT_APP_META_EVENT_PURCHASE as string) || 'meta_purchase'

export const META_CURRENCY = (process.env.REACT_APP_META_CURRENCY as string) || 'USD'
