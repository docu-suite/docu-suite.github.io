VBA projects: 1

Project 1: word/vbaProject.bin
  codepage: 1252
  name: Project
  id: {2DE21ED8-BA05-43B4-8CCF-C09F0A6136A2}
  help context id: 0
  version compatible32: 393222000
  hint: VBA source and compiled P-code are both present; use `docu-vba <file> --macro` or `docu-vba <file> --pcode` for focused emulation.
  project entries: 1
    document: ThisDocument (ThisDocument/&H00000000)
  host extenders: 1
    &H00000001: 3832D640-CF90-11CF-8E43-00A0C911005A VBE ({3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000)
  workspace entries: 2
    ThisDocument: 78, 78, 984, 560, Z
    NewMacros: 52, 52, 1118, 559,
  references: 3
    registered: stdole 00020430-0000-0000-C000-000000000046 C:\Windows\SysWOW64\stdole2.tlb (*\G{00020430-0000-0000-C000-000000000046}#2.0#0#C:\Windows\SysWOW64\stdole2.tlb#OLE Automation)
    project: Normal unknown-guid Normal (*\CNormal)
    registered: Office 2DF8D04C-5BFA-101B-BDE5-00AA0044DE52 C:\Program Files (x86)\Common Files\Microsoft Shared\OFFICE15\MSO[.]DLL (*\G{2DF8D04C-5BFA-101B-BDE5-00AA0044DE52}#2.0#0#C:\Program Files (x86)\Common Files\Microsoft Shared\OFFICE15\MSO[.]DLL#Microsoft Office 15.0 Object Library)
  unknown project records: 0
  protected: yes (CMG: 24, DPB: 20, GC: 22)
  modules: 2

Module 1: ThisDocument (document/class, stream: ThisDocument, bytes: 64)

Private Sub AutoOpen()
MsgBox "Fake, fake, so fake!"
End Sub


Module 2: NewMacros (procedural, stream: NewMacros, bytes: 64)

Private Sub AutoOpen()
MsgBox "Fake, fake, so fake!"
End Sub

