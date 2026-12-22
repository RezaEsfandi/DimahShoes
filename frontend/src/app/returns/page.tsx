import InfoPage, { infoMetadata } from '@/components/shop/InfoPage'

export const generateMetadata = infoMetadata('returns')
export default function Page() { return <InfoPage page="returns" /> }
