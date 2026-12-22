import InfoPage, { infoMetadata } from '@/components/shop/InfoPage'

export const generateMetadata = infoMetadata('privacy')
export default function Page() { return <InfoPage page="privacy" /> }
