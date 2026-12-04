'use client'
import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { Plus, X, Trash2, Edit2, Save, ChevronDown, ChevronUp } from 'lucide-react'
import { TemplateVisualEditor, EmailPreviewFrame, fillSample } from './TemplateVisualEditor'

interface EmailTemplate {
  id: string
  name: string
  subject: string
  html_body: string
  created_at: string
}

const EMPTY = { name: '', subject: '', html_body: '' }

export function EmailTemplates() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [showForm, setShowForm]   = useState(false)
  const [form, setForm]           = useState(EMPTY)
  const [editId, setEditId]       = useState<string | null>(null)
  const [saving, setSaving]       = useState(false)
  const [expanded, setExpanded]   = useState<string | null>(null)
  const formRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()

  useEffect(() => { load() }, [])

  async function load() {
    const { data } = await supabase.from('email_templates').select('*').order('created_at')
    setTemplates(data || [])
  }

  function startEdit(t: EmailTemplate) {
    setEditId(t.id)
    setForm({ name: t.name, subject: t.subject, html_body: t.html_body })
    setShowForm(true)
    setExpanded(null)
    // The form sits above the list; bring it into view after it renders.
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  function cancel() {
    setShowForm(false)
    setEditId(null)
    setForm(EMPTY)
  }

  async function save() {
    if (!form.name || !form.html_body) return
    setSaving(true)
    const { error } = editId
      ? await supabase.from('email_templates').update({ ...form, updated_at: new Date().toISOString() }).eq('id', editId)
      : await supabase.from('email_templates').insert(form)
    setSaving(false)
    if (error) {
      toast.error('Could not save template: ' + error.message)
      return
    }
    toast.success('Template saved.')
    cancel()
    load()
  }

  async function remove(id: string) {
    if (!confirm('Delete this template?')) return
    const { error } = await supabase.from('email_templates').delete().eq('id', id)
    if (error) {
      toast.error(error.code === '23503'
        ? 'This template is used by an email automation. Change or delete that automation first.'
        : 'Could not delete template.')
      return
    }
    load()
  }

  return (
    <div className="bg-surface-2 border border-white/10 rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-slate-100 font-semibold text-lg">Email Templates</h2>
          <p className="text-slate-400 text-sm mt-1">Create HTML email templates for agents to use when sending reports</p>
        </div>
        <button
          onClick={() => { showForm ? cancel() : setShowForm(true) }}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? 'Cancel' : 'New Template'}
        </button>
      </div>

      {showForm && (
        <div ref={formRef} className="scroll-mt-20 bg-surface border border-white/10 rounded-xl p-5 mb-6 space-y-4">
          <h3 className="text-white font-medium text-sm">{editId ? 'Edit Template' : 'New Template'}</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Template Name</label>
              <input
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Initial SEO Audit Report"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder:text-slate-500 focus:outline-none focus:border-orange-500/50"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Default Subject</label>
              <input
                value={form.subject}
                onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                placeholder="Your SEO Audit Report — {{business_name}}"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder:text-slate-500 focus:outline-none focus:border-orange-500/50"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Email Body</label>
            <TemplateVisualEditor
              key={editId ?? 'new'}
              value={form.html_body}
              subject={form.subject}
              onChange={html => setForm(f => ({ ...f, html_body: html }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button onClick={cancel} className="text-slate-400 hover:text-white px-4 py-2 text-sm transition-colors">
              Cancel
            </button>
            <button
              onClick={save}
              disabled={saving || !form.name || !form.html_body}
              className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : editId ? 'Update Template' : 'Save Template'}
            </button>
          </div>
        </div>
      )}

      {templates.length === 0 && !showForm ? (
        <p className="text-center text-slate-400 text-sm py-10">No templates yet. Create one for agents to use.</p>
      ) : (
        <div className="space-y-2">
          {templates.map(t => (
            <div key={t.id} className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-slate-100 text-sm font-medium truncate">{t.name}</p>
                  {t.subject && <p className="text-slate-400 text-xs truncate mt-0.5">Subject: {t.subject}</p>}
                </div>
                <div className="flex items-center gap-1 ml-3 shrink-0">
                  <button
                    onClick={() => setExpanded(expanded === t.id ? null : t.id)}
                    className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                    title="Preview email"
                  >
                    {expanded === t.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => startEdit(t)}
                    className="text-slate-400 hover:text-blue-400 p-1.5 rounded-lg hover:bg-blue-400/10 transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => remove(t.id)}
                    className="text-slate-400 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-400/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {expanded === t.id && (
                <div className="border-t border-white/10 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-400 truncate">
                      <span className="text-slate-500">Subject:</span> {fillSample(t.subject || '')}
                    </p>
                    <button
                      onClick={() => startEdit(t)}
                      className="flex items-center gap-1.5 shrink-0 text-xs text-orange-400 hover:text-orange-300"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>
                  <EmailPreviewFrame html={fillSample(t.html_body)} />
                  <p className="text-xs text-slate-500">Shown with a sample lead (John, Acme Plumbing) that has an approved demo.</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
