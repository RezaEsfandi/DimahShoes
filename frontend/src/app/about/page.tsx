import InfoPage, { infoMetadata } from '@/components/shop/InfoPage'

export const generateMetadata = infoMetadata('about')
export default function Page() { return <InfoPage page="about" /> }
