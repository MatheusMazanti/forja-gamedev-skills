// trecho: piscina
using UnityEngine;
using UnityEngine.Pool;

/// Uma por prefab, em um objeto na origem da cena. Chame Pegar no lugar de Instantiate, e item.Devolver() no lugar de Destroy.
public sealed class Piscina : MonoBehaviour
{
    [SerializeField] ItemDePiscina prefab;
    [SerializeField, Min(1)] int tamanho = 360;         // 600 por segundo que vivem 0,5 s, mais 20%
    [SerializeField] Falta quandoFalta = Falta.ReciclarMaisAntigo;

    ObjectPool<ItemDePiscina> guardados;
    public Emprestimos<ItemDePiscina> Uso { get; private set; }

    void Awake()
    {
        Uso = new Emprestimos<ItemDePiscina>(tamanho, quandoFalta);
        // maxSize não limita quantos estão em jogo, só quantos ficam guardados: o que volta acima dele é destruído.
        guardados = new ObjectPool<ItemDePiscina>(Criar, null, item => item.Guardar(), item => Destroy(item.gameObject),
            collectionCheck: true, defaultCapacity: tamanho, maxSize: quandoFalta == Falta.Crescer ? 10000 : tamanho);

        var todos = new ItemDePiscina[tamanho];         // defaultCapacity só reserva a lista: quem cria os objetos é este laço
        for (int i = 0; i < tamanho; i++) todos[i] = guardados.Get();
        foreach (var item in todos) guardados.Release(item);
    }

    ItemDePiscina Criar()
    {
        var item = Instantiate(prefab, transform);
        item.Preparar(this);
        Uso.Registrar(item);
        item.gameObject.SetActive(false);               // o Awake dos scripts já rodou, e o primeiro tiro não paga por ele
        return item;
    }

    /// Nulo quando a política é Recusar e acabou.
    public ItemDePiscina Pegar(Vector3 onde, Quaternion giro)
    {
        if (!Uso.Pode(out var antigo)) return null;
        if (antigo != null) Devolver(antigo);
        var item = guardados.Get();
        item.Acordar(onde, giro);
        Uso.Saiu(item);
        return item;
    }

    public void Devolver(ItemDePiscina item)
    {
        if (Uso.Voltou(item)) guardados.Release(item);  // collectionCheck só existe no editor: na build, quem barra a devolução dupla é Voltou
    }

    void OnDestroy() // ao sair do jogo ou da cena
    {
        string sugestao = quandoFalta == Falta.Crescer ? $"; tamanho sugerido: {Uso.TamanhoSugerido}" : "";
        Debug.Log($"{name}: pico de {Uso.Pico} em {tamanho}, {Uso.Faltas} faltas{sugestao}");
    }
}
// fim: piscina
