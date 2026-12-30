// trecho: pes-no-chao
using UnityEngine;

// No objeto do Animator, com Avatar Humanoid e IK Pass ligado na camada 0.
[RequireComponent(typeof(Animator))]
public sealed class PesNoChao : MonoBehaviour
{
    static readonly AvatarIKGoal[] Pe = { AvatarIKGoal.LeftFoot, AvatarIKGoal.RightFoot };

    [SerializeField] CharacterController corpo;
    [SerializeField] LayerMask chao = 1; // só o cenário: se pegar o personagem, o pé sobe no próprio colisor
    [SerializeField] PesPresos pes = new PesPresos();

    readonly Quaternion[] giro = { Quaternion.identity, Quaternion.identity };
    Animator animator;

    void Awake() => animator = GetComponent<Animator>();

    void OnAnimatorIK(int camada)
    {
        if (camada != 0) return; // é chamado uma vez por camada com IK Pass
        float dt = Time.deltaTime, y = transform.position.y;
        for (int i = 0; i < 2; i++)
        {
            Vector3 clipe = animator.GetIKPosition(Pe[i]), olhar = clipe + pes.Desvio(i), piso = new Vector3(olhar.x, y, olhar.z), normal = Vector3.up;
            if (Physics.Raycast(olhar + Vector3.up * 0.5f, Vector3.down, out RaycastHit toque, 1f, chao, QueryTriggerInteraction.Ignore)) { piso = toque.point; normal = toque.normal; }
            float tornozelo = i == 0 ? animator.leftFeetBottomHeight : animator.rightFeetBottomHeight;
            animator.SetIKPositionWeight(Pe[i], 1f);
            animator.SetIKPosition(Pe[i], pes.Passo(i, clipe, piso, y, tornozelo, corpo.isGrounded, dt));

            Quaternion rampa = corpo.isGrounded ? Quaternion.FromToRotation(Vector3.up, normal) : Quaternion.identity;
            giro[i] = Quaternion.RotateTowards(giro[i], rampa, 360f * dt); // na quina da rampa, o normal muda de uma vez
            animator.SetIKRotationWeight(Pe[i], 1f);
            animator.SetIKRotation(Pe[i], giro[i] * animator.GetIKRotation(Pe[i]));
        }
        animator.bodyPosition += Vector3.up * pes.Quadril(dt);
    }
}
// fim: pes-no-chao
