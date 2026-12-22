import InfoPage, { infoMetadata } from '@/components/shop/InfoPage'

export const generateMetadata = infoMetadata('shipping')
export default function Page() { return <InfoPage page="shipping" /> }
