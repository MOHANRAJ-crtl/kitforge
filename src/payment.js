let sdk
function checkoutScript() {
  if (window.Razorpay) return Promise.resolve()
  if (!sdk)
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://checkout.razorpay.com/v1/checkout.js'
      script.onload = resolve
      script.onerror = () => {
        sdk = null
        script.remove()
        reject(new Error('Razorpay checkout could not load.'))
      }
      document.head.append(script)
    })
  return sdk
}

export async function openPayment(entry, shipping, email) {
  await checkoutScript()
  return new Promise((resolve, reject) => {
    const modal = new window.Razorpay({
      key: entry.key,
      order_id: entry.order_id,
      amount: entry.amount,
      currency: 'INR',
      name: 'KITFORGE',
      description: 'Custom sportswear order',
      prefill: { name: shipping.name, email, contact: shipping.phone },
      theme: { color: '#171b19' },
      handler: resolve,
      modal: {
        ondismiss: () =>
          reject(new Error('Payment window closed. You can retry checkout.')),
      },
    })
    modal.open()
  })
}
