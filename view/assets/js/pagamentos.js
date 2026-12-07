let pagamentosData = [];

document.addEventListener('DOMContentLoaded', () => {
    if (!requireAuth()) return;

    document.getElementById('btnFiltrarPagamentos')?.addEventListener('click', renderPagamentos);
    document.getElementById('pagamentoBusca')?.addEventListener('input', renderPagamentos);
    document.getElementById('pagamentoStatus')?.addEventListener('change', renderPagamentos);
    document.getElementById('pagamentoMetodo')?.addEventListener('change', renderPagamentos);
    document.getElementById('paymentModal')?.addEventListener('show.bs.modal', mostrarDetalhesPagamento);

    carregarPagamentos();
});

async function carregarPagamentos() {
    const tbody = document.getElementById('pagamentosTableBody');
    try {
        const [pagamentos, cobrancas, clientes] = await Promise.all([
            apiRequest('/pagamentos'),
            apiRequest('/cobrancas'),
            apiRequest('/clientes')
        ]);
        pagamentosData = combinarRegistros(
            Array.isArray(pagamentos) ? pagamentos : [],
            Array.isArray(cobrancas) ? cobrancas : [],
            Array.isArray(clientes) ? clientes : []
        );
        renderPagamentos();
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-danger">Não foi possível carregar os pagamentos: ${escapeHtml(error.message)}</td></tr>`;
        document.getElementById('pagamentosContagem').textContent = 'Falha ao carregar';
    }
}

function combinarRegistros(pagamentos, cobrancas, clientes) {
    const cobrancasPorId = new Map(cobrancas.map(cobranca => [String(cobranca.id), cobranca]));
    const clientesPorId = new Map(clientes.map(cliente => [String(cliente.id), cliente]));
    const registros = pagamentos.map(pagamento => {
        const cobranca = cobrancasPorId.get(String(pagamento.cobrancaId));
        const cliente = cobranca ? clientesPorId.get(String(cobranca.clienteId)) : null;
        return criarRegistro({
            key: `pagamento-${pagamento.id}`,
            id: pagamento.id,
            cobrancaId: pagamento.cobrancaId,
            status: pagamento.status,
            metodo: pagamento.metodo || (cobranca && cobranca.metodoPagamento),
            valor: pagamento.valor,
            data: pagamento.criadoEm,
            cobranca,
            cliente
        });
    });

    cobrancas.filter(cobranca => cobranca.status === 'PENDENTE').forEach(cobranca => {
        const cliente = clientesPorId.get(String(cobranca.clienteId));
        registros.push(criarRegistro({
            key: `cobranca-${cobranca.id}`,
            id: `COB-${cobranca.id}`,
            cobrancaId: cobranca.id,
            status: 'PENDENTE',
            metodo: cobranca.metodoPagamento,
            valor: cobranca.valor,
            data: cobranca.criadoEm || cobranca.dataVencimento,
            cobranca,
            cliente
        }));
    });

    return registros.sort((a, b) => new Date(b.data || 0) - new Date(a.data || 0));
}

function criarRegistro(dados) {
    const cliente = dados.cliente || {};
    const cobranca = dados.cobranca || {};
    return {
        ...dados,
        clienteNome: cliente.nome || cobranca.clienteNome || 'Cliente não informado',
        clienteCpf: cliente.cpf || '',
        clienteEmail: cliente.email || '',
        descricao: cobranca.descricao || ''
    };
}

function renderPagamentos() {
    const tbody = document.getElementById('pagamentosTableBody');
    if (!tbody) return;

    const termo = normalizarTexto(document.getElementById('pagamentoBusca').value);
    const status = document.getElementById('pagamentoStatus').value;
    const metodo = document.getElementById('pagamentoMetodo').value;
    const filtrados = pagamentosData.filter(registro => {
        const textoBusca = normalizarTexto([
            registro.clienteNome,
            registro.clienteCpf,
            registro.id,
            registro.cobrancaId,
            registro.descricao
        ].join(' '));
        return (!termo || textoBusca.includes(termo))
            && (!status || registro.status === status)
            && (!metodo || registro.metodo === metodo);
    });

    document.getElementById('pagamentosContagem').textContent =
        `Exibindo ${filtrados.length} de ${pagamentosData.length} registros`;
    if (filtrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-secondary">Nenhum pagamento encontrado.</td></tr>';
        return;
    }

    tbody.innerHTML = filtrados.map(registro => `
        <tr>
            <td class="ps-4">
                <h6 class="mb-0 fw-bold text-dark fs-sm">${escapeHtml(registro.clienteNome)}</h6>
                <small class="text-secondary font-monospace text-xs">#${escapeHtml(registro.id)}</small>
            </td>
            <td class="text-secondary fs-sm align-middle">${escapeHtml(formatarDataPagamento(registro.data))}</td>
            <td class="align-middle"><span class="badge bg-light text-dark border">${escapeHtml(formatarMetodoPagamento(registro.metodo))}</span></td>
            <td class="align-middle">${renderStatusPagamento(registro.status)}</td>
            <td class="text-end fw-bold text-dark align-middle">${escapeHtml(formatarMoedaPagamento(registro.valor))}</td>
            <td class="text-center pe-4 align-middle">
                <button class="btn btn-sm btn-light" type="button" data-bs-toggle="modal" data-bs-target="#paymentModal" data-record-key="${escapeHtml(registro.key)}" aria-label="Ver detalhes do pagamento">
                    <i class="bi bi-eye"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function mostrarDetalhesPagamento(event) {
    const chave = event.relatedTarget?.dataset.recordKey;
    const registro = pagamentosData.find(item => item.key === chave);
    if (!registro) return;

    document.getElementById('paymentDetails').innerHTML = `
        <div class="text-center mb-4">
            <h2 class="fw-bold brand-text-dark mb-1">${escapeHtml(formatarMoedaPagamento(registro.valor))}</h2>
            ${renderStatusPagamento(registro.status)}
        </div>
        <div class="bg-light rounded-3 p-3 mb-4">
            ${linhaDetalhe('ID do pagamento', registro.id)}
            ${linhaDetalhe('Cobrança', registro.cobrancaId)}
            ${linhaDetalhe('Data', formatarDataPagamento(registro.data))}
            ${linhaDetalhe('Método', formatarMetodoPagamento(registro.metodo))}
            ${linhaDetalhe('Descrição', registro.descricao || '-')}
        </div>
        <h6 class="fw-bold mb-2">Cliente</h6>
        <p class="mb-1">${escapeHtml(registro.clienteNome)}</p>
        <small class="text-secondary">${escapeHtml(registro.clienteCpf || 'CPF não informado')}${registro.clienteEmail ? ` · ${escapeHtml(registro.clienteEmail)}` : ''}</small>
    `;
}

function linhaDetalhe(rotulo, valor) {
    return `<div class="d-flex justify-content-between gap-3 mb-2"><span class="text-secondary fs-sm">${escapeHtml(rotulo)}</span><span class="fw-bold fs-sm text-end">${escapeHtml(valor)}</span></div>`;
}

function renderStatusPagamento(status) {
    const estados = {
        APROVADO: ['Concluído', 'success', 'check-circle'],
        PENDENTE: ['Pendente', 'warning text-dark', 'clock'],
        RECUSADO: ['Falhou', 'danger', 'x-circle'],
        ESTORNADO: ['Estornado', 'secondary', 'arrow-counterclockwise']
    };
    const [rotulo, classe, icone] = estados[status] || ['Indefinido', 'secondary', 'question-circle'];
    return `<span class="badge bg-${classe} rounded-pill"><i class="bi bi-${icone} me-1"></i>${rotulo}</span>`;
}

function formatarMetodoPagamento(metodo) {
    return ({ PIX: 'Pix', CARTAO: 'Cartão', BOLETO: 'Boleto' })[metodo] || metodo || 'Não informado';
}

function formatarMoedaPagamento(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarDataPagamento(valor) {
    if (!valor) return '-';
    const data = /^\d{4}-\d{2}-\d{2}$/.test(valor)
        ? new Date(`${valor}T12:00:00`)
        : new Date(valor);
    if (Number.isNaN(data.getTime())) return '-';
    return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: valor.includes('T') ? 'short' : undefined });
}

function normalizarTexto(valor) {
    return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function escapeHtml(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caractere => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caractere]);
}