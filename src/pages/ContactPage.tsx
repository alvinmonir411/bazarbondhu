import { useState } from 'react';
import { CheckCircle2, Clock, MapPin, MessageCircle, Phone } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { PUBLIC_PHONE_DISPLAY, buildWhatsAppUrl } from '../lib/assets';
import { contactInquirySchema } from '../shared/types';

export function ContactPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = contactInquirySchema.safeParse({ name, phone, subject, message });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check your inputs.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/contact', { method: 'POST', body: parsed.data });
      setSubmitted(true);
      setName('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="max-w-2xl">
        <p className="text-sm font-medium text-[#009A3E]">Contact & WhatsApp Support</p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#064E27] mt-2">
          Talk directly to our South Banasree team
        </h1>
        <p className="text-sm text-[#064E27]/75 mt-3 leading-relaxed">
          Have a special sourcing question, family event bazar inquiry, or need help with an active
          order? Reach us on WhatsApp or send a message below.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#064E27] text-white rounded-xl p-6">
            <div className="flex items-center gap-2 text-[#FF6B00] text-sm font-semibold">
              <MessageCircle className="w-4 h-4" />
              Fastest Response via WhatsApp
            </div>
            <h2 className="text-xl font-bold mt-2">Chat with BazarBondhu Coordinator</h2>
            <p className="text-sm text-white/75 mt-2 leading-relaxed">
              Ideal for quick questions about morning availability, fish/meat cutting preferences,
              or South Banasree delivery coordination.
            </p>
            <a
              href={buildWhatsAppUrl('Assalamu Alaikum BazarBondhu! I have a question about personal grocery shopping in South Banasree.')}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center justify-center w-full px-5 py-3 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg transition-colors min-h-[44px]"
            >
              Open WhatsApp Chat
            </a>
          </div>

          <div className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#009A3E] shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-[#064E27]">Service Coverage</p>
                <p className="text-[#064E27]/75 mt-0.5">
                  South Banasree (Blocks A–M & Main Road), Khilgaon, Dhaka
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-4 border-t border-[#064E27]/10">
              <Clock className="w-4 h-4 text-[#009A3E] shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-[#064E27]">Operating Schedule</p>
                <p className="text-[#064E27]/75 mt-0.5">
                  Order Review: 8:00 AM – 10:00 PM · Evening Delivery: 5:00 PM – 9:30 PM
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-4 border-t border-[#064E27]/10">
              <Phone className="w-4 h-4 text-[#009A3E] shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-[#064E27]">Phone & WhatsApp Desk</p>
                <p className="font-mono text-[#064E27] font-semibold mt-0.5 tabular-nums">
                  {PUBLIC_PHONE_DISPLAY}
                </p>
                <p className="text-[#064E27]/75 mt-0.5 font-bn">
                  বাংলা ও ইংরেজি — দুই ভাষাতেই অর্ডার ও সহায়তা।
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#064E27]/10 rounded-xl p-6 sm:p-8">
          <h2 className="text-lg font-bold text-[#064E27]">Send a Message</h2>
          <p className="text-xs text-[#064E27]/65 mt-1">
            Messages are saved directly to our coordinator inbox and answered promptly.
          </p>

          {submitted && (
            <div className="mt-5 p-4 rounded-xl bg-[#009A3E]/10 border border-[#009A3E]/25 flex items-start gap-3 text-sm text-[#064E27]">
              <CheckCircle2 className="w-5 h-5 text-[#009A3E] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Message received!</p>
                <p className="text-xs text-[#064E27]/75 mt-0.5">
                  Thank you for contacting BazarBondhu. Our team will get back to you shortly.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Your Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Subject *
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Question about Family Full Bazar delivery"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Message *
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us how we can help..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg transition-colors min-h-[44px] cursor-pointer"
            >
              {submitting ? 'Sending Message...' : 'Send Message'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
