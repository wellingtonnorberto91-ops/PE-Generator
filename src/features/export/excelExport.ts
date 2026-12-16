import ExcelJS from 'exceljs';
import type { ModuleTeachingPlan } from '../ai-core/gemini';

function triggerDownload(buffer: ExcelJS.Buffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportTeachingPlanToExcel(plan: ModuleTeachingPlan) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PE Generator - Educação Profissional';
  wb.created = new Date();

  // 1. Aba Identificação & Situação de Aprendizagem
  const ws1 = wb.addWorksheet('1. Plano de Ensino');
  ws1.columns = [
    { header: 'Campo / Seção', key: 'field', width: 32 },
    { header: 'Descrição / Conteúdo Pedagógico', key: 'value', width: 90 },
  ];

  ws1.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws1.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  const rows1: Array<[string, string]> = [
    ['Docente', plan.identificacao.docente],
    ['Curso', plan.identificacao.curso],
    ['Unidade Curricular', plan.identificacao.unidadeCurricular],
    ['Módulo / Turma', plan.identificacao.modulo],
    ['Semestre', plan.identificacao.semestre],
    ['Carga Horária Total', `${plan.identificacao.chTotal}h`],
    ['Carga Horária Formativa', `${plan.identificacao.chFormativa}h`],
    ['Carga Horária Somativa', `${plan.identificacao.chSomativa}h`],
    ['Capacidades Técnicas', plan.competencias.capacidadesTecnicas.join(' | ')],
    ['Conhecimentos', plan.competencias.conhecimentos.join(' | ')],
    ['Capacidades Socioemocionais', plan.competencias.capacidadesSociais.join(' | ')],
    ['SA Formativa - Contexto', plan.situacaoAprendizagem.contexto],
    ['SA Formativa - Desafio', plan.situacaoAprendizagem.desafio],
    ['SA Formativa - Atividades', plan.situacaoAprendizagem.atividades.join('; ')],
    ['SA Formativa - Recursos', plan.situacaoAprendizagem.recursos.join('; ')],
    ['SA Formativa - Resultados Esperados', plan.situacaoAprendizagem.resultadosEsperados.join('; ')],
    ['Situação-Problema Somativa - Título', plan.situacaoProblema.titulo],
    ['Situação-Problema Somativa - Descrição', plan.situacaoProblema.descricao],
    ['Situação-Problema Somativa - Entregáveis', plan.situacaoProblema.entregaveis.join('; ')],
  ];

  rows1.forEach(([field, value]) => {
    const r = ws1.addRow({ field, value });
    r.getCell('field').font = { bold: true };
    r.alignment = { wrapText: true, vertical: 'top' };
  });

  // 2. Aba Planejamento Didático
  const ws2 = wb.addWorksheet('2. Planejamento Didático');
  ws2.columns = [
    { header: 'Estratégia', key: 'estrategia', width: 28 },
    { header: 'Conteúdo / Conhecimentos', key: 'conteudo', width: 38 },
    { header: 'Recursos', key: 'recursos', width: 32 },
    { header: 'CH (h)', key: 'ch', width: 12 },
    { header: 'Intervenção do Docente', key: 'intervencao', width: 42 },
    { header: 'Capacidades Associadas', key: 'capacidades', width: 38 },
  ];
  ws2.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws2.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  plan.planejamentoDidatico.forEach(item => {
    const r = ws2.addRow({
      estrategia: item.estrategia,
      conteudo: item.conteudo,
      recursos: item.recursos,
      ch: item.cargaHoraria,
      intervencao: item.intervencao,
      capacidades: (item.capacidades || []).join('; '),
    });
    r.alignment = { wrapText: true, vertical: 'top' };
  });

  // 3. Aba Critérios e Níveis
  const ws3 = wb.addWorksheet('3. Avaliação e Rubricas');
  ws3.columns = [
    { header: 'Etapa', key: 'etapa', width: 18 },
    { header: 'Tipo', key: 'tipo', width: 16 },
    { header: 'Critério de Avaliação', key: 'criterio', width: 55 },
    { header: 'Evidência / Classificação', key: 'evidencia', width: 45 },
  ];
  ws3.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws3.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  plan.avaliacaoFormativa.criterios.forEach(c => {
    const r = ws3.addRow({
      etapa: 'Formativa',
      tipo: c.tipo === 'critico' ? 'Crítico' : 'Desejável',
      criterio: c.criterio,
      evidencia: c.evidencia,
    });
    r.alignment = { wrapText: true, vertical: 'top' };
  });

  plan.avaliacaoSomativa.criterios.forEach(c => {
    const r = ws3.addRow({
      etapa: 'Somativa',
      tipo: c.tipo === 'critico' ? 'Crítico' : 'Desejável',
      criterio: c.criterio,
      evidencia: c.evidencia,
    });
    r.alignment = { wrapText: true, vertical: 'top' };
  });

  ws3.addRow({});
  const rubricHeader = ws3.addRow({
    etapa: 'Nível Rubrica',
    tipo: 'Classificação',
    criterio: 'Critérios Atingidos',
    evidencia: 'Nota Final',
  });
  rubricHeader.font = { bold: true };

  plan.niveisDesempenho.forEach(n => {
    ws3.addRow({
      etapa: `Nível ${n.nivel}`,
      tipo: n.tipo,
      criterio: n.criteriosAtingidos,
      evidencia: String(n.notaFinal),
    });
  });

  const safeUnit = plan.identificacao.unidadeCurricular.replace(/[^a-zA-Z0-9_-]/g, '_');
  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(buf, `Plano_Ensino_${safeUnit}.xlsx`);
}

export async function exportScheduleGanttToExcel(params: {
  className: string;
  moduleName: string;
  dates: string[];
  hoursPerDay: number;
  rows: Array<{ name: string; qa?: number; type: string; activeDates: Set<string> }>;
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Cronograma Gantt');

  const cols: Partial<ExcelJS.Column>[] = [
    { header: 'Assuntos / Estratégias', key: 'name', width: 48 },
    { header: 'QA (h)', key: 'qa', width: 10 },
  ];

  params.dates.forEach(d => {
    cols.push({ header: d.slice(5), key: `d_${d}`, width: 7 });
  });

  ws.columns = cols;
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  params.rows.forEach(row => {
    const rowData: Record<string, string | number> = {
      name: row.name,
      qa: row.qa ?? '',
    };
    params.dates.forEach(d => {
      if (row.activeDates.has(d)) {
        rowData[`d_${d}`] = row.type === 'lesson' ? params.hoursPerDay : 'X';
      } else {
        rowData[`d_${d}`] = '';
      }
    });
    const added = ws.addRow(rowData);
    added.alignment = { vertical: 'middle', wrapText: true };
  });

  const safeMod = params.moduleName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(buf, `Cronograma_${safeMod}.xlsx`);
}
