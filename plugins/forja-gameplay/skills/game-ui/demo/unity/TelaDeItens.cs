// trecho: itens
using System;
using System.Collections.Generic;
using UnityEngine.UIElements;

/// Lista longa: o ListView já recicla as linhas. O que falta nele é a altura fixa, a seleção ligada e o foco inicial.
public sealed class TelaDeItens
{
    readonly ListView lista;
    public event Action<int> Escolhido;                                       // A, Enter ou clique duplo

    public TelaDeItens(ListView lista, List<string> itens)
    {
        this.lista = lista;
        lista.itemsSource = itens;
        lista.fixedItemHeight = 48f;
        lista.selectionType = SelectionType.Single;                           // com None, a lista ignora o controle e o teclado
        lista.makeItem = () => { var l = new Label(); l.AddToClassList("item"); return l; };
        lista.bindItem = (linha, i) => ((Label)linha).text = itens[i];        // roda ao rolar: nada de += em evento aqui, a linha é reaproveitada
        lista.itemsChosen += _ => { if (lista.selectedIndex >= 0) Escolhido?.Invoke(lista.selectedIndex); };
    }

    /// Ao abrir a tela, e depois de comprar, vender ou filtrar: a lista não percebe sozinha que os dados mudaram.
    public void Mostrar(int i)
    {
        lista.RefreshItems();
        i = Math.Min(i, lista.itemsSource.Count - 1);
        if (i < 0) return;                                                    // vazia: deixe o foco no botão de voltar
        lista.SetSelection(i); lista.ScrollToItem(i); lista.Focus();
    }

    /// L1 e R1: Pular(-8) e Pular(8). Item por item, a 10 por segundo, 800 itens levam 80 s.
    public void Pular(int itens) => Mostrar(Math.Max(0, lista.selectedIndex + itens));
}
// fim: itens
