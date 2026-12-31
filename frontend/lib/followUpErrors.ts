/**
 * Map HTTP / transport error status codes from `/api/proxy/situations/[id]/messages`
 * into user-actionable localized follow-up error banners.
 */
export function getFollowUpErrorMessage(
  status: number | undefined,
  locale: string
): string {
  const isHi = locale === "hi";
  if (status === 401) {
    return isHi
      ? "आपका सत्र समाप्त हो गया है। कृपया पुनः साइन इन करें।"
      : "Your session has expired. Please sign in again.";
  }
  if (status === 408 || status === 503 || status === 504) {
    return isHi
      ? "फ़ॉलो-अप सेवा का समय समाप्त हो गया या वह अस्थायी रूप से अनुपलब्ध है। आपका प्रश्न सुरक्षित है — कृपया पुनः प्रयास करें।"
      : "The follow-up request timed out or is temporarily unavailable. Your question is preserved — safe to retry.";
  }
  if (status === 404 || status === 409 || status === 422) {
    return isHi
      ? "यह फ़ॉलो-अप अनुरोध वर्तमान रिकवरी स्थिति से मेल नहीं खा सका। कृपया अपने प्रश्न की जाँच करें या पेज रीफ़्रेश करें।"
      : "This follow-up request could not be matched to the current recovery state. Please check your question or refresh and retry.";
  }
  return isHi
    ? "फ़ॉलो-अप सेवा से संपर्क नहीं हो सका। आपका प्रश्न सुरक्षित है।"
    : "Could not reach the follow-up service. Your question is preserved.";
}
